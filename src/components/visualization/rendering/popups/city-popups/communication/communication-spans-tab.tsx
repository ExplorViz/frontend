import { requestCommunicationSpans } from 'explorviz-frontend/src/utils/landscape/landscape-requests';
import AggregatedCommunication from 'explorviz-frontend/src/utils/landscape-schemes/dynamic/aggregated-communication';
import { CommSpans, SpanPair } from 'explorviz-frontend/src/utils/landscape-schemes/telemetry/traces';
import { useEffect, useRef, useState } from 'react';
import { Accordion, Spinner } from 'react-bootstrap';
import SpanDetailsCard from 'explorviz-frontend/src/components/visualization/rendering/popups/city-popups/span-details-card';

interface CommunicationSpansTabProps {
  communication: AggregatedCommunication;
}

/** Displays the spans underlying a communication in a scrollable list */
export default function CommunicationSpansTab({ communication }: CommunicationSpansTabProps) {
  const [commSpans, setCommSpans] = useState<CommSpans | null>(null);

  const spanRefs = useRef(new Map<string, HTMLElement>());

  useEffect(() => {
    const request = new AbortController();

    const fetchSpanData = async () => {
      try {
        const receivedSpans = await requestCommunicationSpans(communication, request.signal);
        if (!request.signal.aborted) {
          setCommSpans(receivedSpans);
        }
      } catch (error) {
        if (request.signal.aborted) {
          return;
        }
        console.error(error);
        setCommSpans({ spans: {}, pairs: [] });
      }
    };
    fetchSpanData();

    return () => request.abort();
  }, [communication]);

  const scrollToSpanPair = (pair: SpanPair) => {
    const element = spanRefs.current.get(`${pair.parentSpanId}-${pair.childSpanId}`);
    if (element) {
      element.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
    }
  };

  return (
    <div className="mt-3 w-auto">
      {!commSpans ? (
        <div className="text-center p-3">
          <Spinner animation="border" size="sm" />
          <span className="ms-2">Loading spans...</span>
        </div>
      ) : commSpans.pairs.length > 0 ? (
        <Accordion alwaysOpen={true} className="pe-1" style={{ width: '500px', minWidth: '500px' }}>
          {commSpans.pairs.map((pair) => {
            const parentSpan = commSpans.spans[pair.parentSpanId];
            const childSpan = commSpans.spans[pair.childSpanId];

            if (!parentSpan || !childSpan) {
              console.error(`Missing span info for span pair ${pair}`);
            }

            return (
              <Accordion.Item
                className="mb-2 border rounded-0"
                key={`${pair.parentSpanId}-${pair.childSpanId}`}
                eventKey={`${pair.parentSpanId}-${pair.childSpanId}`}
              >
                <Accordion.Button className="border-0 rounded-0">
                  <code className="text-dark">
                    <b>
                      {pair.parentSpanId} &#10132; {pair.childSpanId}
                    </b>
                  </code>
                </Accordion.Button>
                <Accordion.Body
                  ref={(element) => {
                    if (element) {
                      spanRefs.current.set(`${pair.parentSpanId}-${pair.childSpanId}`, element);
                    } else {
                      spanRefs.current.delete(`${pair.parentSpanId}-${pair.childSpanId}`);
                    }
                  }}
                >
                  <h6>
                    Parent span <code className="text-dark">({pair.parentSpanId})</code>:
                  </h6>
                  <SpanDetailsCard span={parentSpan} />
                  <br />
                  <h6>
                    Child span <code className="text-dark">({pair.childSpanId})</code>:
                  </h6>
                  <SpanDetailsCard span={childSpan} onParentSpanIdClick={() => scrollToSpanPair(pair)} />
                </Accordion.Body>
              </Accordion.Item>
            );
          })}
        </Accordion>
      ) : (
        <div className="text-center text-muted p-3">Failed to fetch spans for this communication.</div>
      )}
    </div>
  );
}
