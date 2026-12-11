import CopyButton from 'explorviz-frontend/src/components/ui/copy-button.tsx';
import PopupData from 'explorviz-frontend/src/stores/ui/popup-data';
import { BoxData } from 'explorviz-frontend/src/view-objects/city/embedded-browser/html-visualizer';

interface HtmlPopupProps {
  data: PopupData;
}

function isBoxData(entity: object): entity is BoxData {
  return 'htmlNode' in entity;
}

export default function HtmlPopup({ data }: HtmlPopupProps) {
  const boxData = data.entity;
  if (!isBoxData(boxData)) {
    return null;
  }
  const tagName = '<' + boxData.htmlNode.tagName.toLowerCase() + '>';

  return (
    <>
      <h3 className="popover-header">
        <div className="d-flex align-items-center justify-content-center gap-2">
          <div className="text-center text-break fw-bold pl-1">{tagName}</div>
          <CopyButton text={tagName} />
        </div>
      </h3>
      <div style={{ maxHeight: '10rem', overflowY: 'scroll' }}>{boxData.htmlWithText}</div>
    </>
  );
}
