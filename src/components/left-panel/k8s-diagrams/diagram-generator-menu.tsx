import SettingLabel from 'explorviz-frontend/src/components/right-panel/settings/setting-label';
import { type DiagramType } from 'explorviz-frontend/src/hooks/useDiagramGenerator';
import { useRef, useState } from 'react';

export function DiagramGeneratorMenu({
  onGenerate,
  isRunning,
}: {
  onGenerate: (type: DiagramType, path?: string, file?: File) => void;
  isRunning: boolean;
}) {
  const [type, setType] = useState<DiagramType>('manifest');
  const [path, setPath] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleGenerate = () => {
    onGenerate(type, path || undefined, file || undefined);
    // Clear file after generate so both path and file inputs are usable again
    if (file) {
      setFile(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  return (
    <>
      <div className="panel-row">
        <SettingLabel name="Source Type" htmlFor="kube-diagram-type" />
        <div className="panel-control">
          <select
            id="kube-diagram-type"
            className="panel-select"
            value={type}
            onChange={(e) => setType(e.target.value as DiagramType)}
          >
            <option value="manifest">Manifest</option>
            <option value="kustomize">Kustomize</option>
            <option value="helmfile">Helmfile</option>
          </select>
        </div>
      </div>

      <div className="panel-row stacked">
        <SettingLabel name="Path" htmlFor="kube-diagram-path" />
        <input
          id="kube-diagram-path"
          className="panel-input"
          placeholder="Path"
          value={path}
          disabled={!!file}
          onChange={(e) => setPath(e.target.value)}
        />
      </div>

      <div className="panel-row stacked">
        <SettingLabel name="Or upload a file" htmlFor="kube-diagram-file" />
        <input
          id="kube-diagram-file"
          ref={fileInputRef}
          className="panel-file-input"
          type="file"
          accept=".yaml,.yml"
          onChange={(e) => {
            const selectedFile = e.target.files?.[0] ?? null;
            setFile(selectedFile);
            if (selectedFile) {
              setPath('');
            }
          }}
        />
      </div>

      <div className="panel-row kube-diagram-generate-row">
        <button
          type="button"
          className="panel-action primary"
          disabled={isRunning || (!path && !file)}
          onClick={handleGenerate}
        >
          {isRunning ? 'Generating…' : 'Generate'}
        </button>
      </div>
    </>
  );
}
