#!/bin/sh
set -eu

# This hook runs before nginx's 20-envsubst-on-templates.sh. Keep nginx variables
# intact by substituting only the resolver here; the official hook handles ENV.
RESOLVER=${RESOLVER:-$(awk '/^nameserver/ { print $2; exit }' /etc/resolv.conf)}
: "${RESOLVER:?No DNS resolver found; set RESOLVER explicitly}"
sed -i "s|\${RESOLVER}|$RESOLVER|g" /etc/nginx/templates/default.conf.template

# Retain support for images built with the older URL placeholders. Empty bases
# produce same-origin requests without knowing the server's hostname or scheme.
# Escape sed replacement characters (values are inserted into string literals).
escape_replacement() {
  printf '%s' "$1" | sed 's/[\\&|]/\\&/g'
}
PUBLIC_BASE=$(escape_replacement "${FRONTEND_HOST_URL:-}")
DEFAULT_NICKNAME=$(escape_replacement "${VITE_AUTH_DISABLED_NICKNAME:-dev-user}")
DEFAULT_TOKEN=$(escape_replacement "${ONLY_SHOW_TOKEN:-}")
case "${KEYCLOAK_AUTH_ENABLED:-false}" in
  true) SKIP_LOGIN=false ;;
  false) SKIP_LOGIN=true ;;
  *) echo 'KEYCLOAK_AUTH_ENABLED must be true or false' >&2; exit 1 ;;
esac

find /usr/share/nginx/html -type f \( -name '*.js' -o -name '*.css' -o -name '*.html' \) \
  -exec sed -i \
    -e "s|change-code-analyzer-url|$PUBLIC_BASE|g" \
    -e "s|change-landscape-url|$PUBLIC_BASE|g" \
    -e "s|change-trace-url|$PUBLIC_BASE|g" \
    -e "s|change-metrics-url|$PUBLIC_BASE|g" \
    -e "s|change-log-url|$PUBLIC_BASE|g" \
    -e "s|change-vscode-url|$PUBLIC_BASE|g" \
    -e "s|change-git-facade-url|$PUBLIC_BASE|g" \
    -e "s|change-user-url|$PUBLIC_BASE|g" \
    -e "s|change-copilot-url|$PUBLIC_BASE|g" \
    -e "s|change-keycloak-url|$PUBLIC_BASE|g" \
    -e "s|change-nickname|$DEFAULT_NICKNAME|g" \
    -e "s|change-token|$DEFAULT_TOKEN|g" '{}' +

case "${OTEL_SDK_DISABLED:-true}" in
  true) OTEL_ENABLED=false ;;
  false) OTEL_ENABLED=true ;;
  *) echo 'OTEL_SDK_DISABLED must be true or false' >&2; exit 1 ;;
esac

# Write runtime values separately: Vite folds build-time boolean comparisons.
printf 'window.explorvizConfig = {"skipLogin":%s,"otelEnabled":%s};\n' "$SKIP_LOGIN" "$OTEL_ENABLED" \
  > /usr/share/nginx/html/runtime-config.js

# ngx_otel_module refuses to start without an exporter, so it is loaded only
# when telemetry is enabled. Removing old files keeps container restarts correct.
mkdir -p /etc/nginx/otel.d
rm -f /etc/nginx/conf.d/otel.conf /etc/nginx/otel.d/*.conf
sed -i '/ngx_otel_module/d' /etc/nginx/nginx.conf
if [ "$OTEL_ENABLED" = true ]; then
  # These values are written into the nginx configuration verbatim.
  case "${OTEL_ENDPOINT:?}${OTEL_HTTP_ENDPOINT:?}${OTEL_SERVICE_NAME:?}" in
    *[\;\"\'{}[:space:]]*) echo 'OTEL_* values must not contain ; quotes braces or whitespace' >&2; exit 1 ;;
  esac
  sed -i '1i load_module modules/ngx_otel_module.so;' /etc/nginx/nginx.conf

  cat > /etc/nginx/conf.d/otel.conf <<EOF
otel_exporter {
  endpoint $OTEL_ENDPOINT;
}
otel_service_name $OTEL_SERVICE_NAME;

# Static files and the trace export itself are not traced.
map \$uri \$otel_trace_request {
  ~^/v1/traces\$ off;
  ~\.(?:css|glb|gltf|html|ico|jpe?g|js|json|map|png|svg|txt|wasm|woff2?|xml)\$ off;
  default on;
}
otel_trace \$otel_trace_request;
# Continue traces started in the browser and pass them on to the backend.
otel_trace_context propagate;
# Spans always carry the client address (net.sock.peer.addr); the module cannot
# remove it, so the collector has to delete it (privacy statement, section 5.1).
EOF

  cat > /etc/nginx/otel.d/browser-traces.conf <<EOF
location = /v1/traces {
  limit_except POST { deny all; }
  client_max_body_size 1m;
  set \$upstream_otel_http $OTEL_HTTP_ENDPOINT;
  proxy_pass \$upstream_otel_http;
}
EOF
fi
