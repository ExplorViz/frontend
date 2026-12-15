import OverlayTrigger from 'react-bootstrap/OverlayTrigger';
import Tooltip from 'react-bootstrap/Tooltip';
import { SocialMetricInfo } from 'explorviz-frontend/src/utils/landscape/social-metrics';

/** Tells that the heatmap metric ignores a selection. The selection still applies to Building Config. */
export default function IgnoredSelectionBadge({ metric }: { metric: SocialMetricInfo }) {
  return (
    <OverlayTrigger
      placement="top"
      trigger={['hover', 'focus']}
      overlay={
        <Tooltip>
          {metric.ignoredSelectionReason} It still applies to the social metrics mapped in Building Config.
        </Tooltip>
      }
    >
      <span className="social-metrics-ignored-badge" tabIndex={0}>
        Not used by {metric.label}
      </span>
    </OverlayTrigger>
  );
}
