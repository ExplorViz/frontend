import SettingLabel from 'explorviz-frontend/src/components/right-panel/settings/setting-label';

export default function ButtonSetting({ setting, onClick, settingId }: any) {
  return (
    <div className="panel-row">
      <SettingLabel name={setting.displayName} description={setting.description} />
      <div className="panel-control">
        <button
          type="button"
          className={`panel-action ${setting.type}`}
          title={setting.description}
          onClick={() => onClick(settingId)}
        >
          {setting.buttonText}
        </button>
      </div>
    </div>
  );
}
