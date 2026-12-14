import ApiTokenSelection from 'explorviz-frontend/src/components/landscapes/api-token-selection';
import useRequest from 'explorviz-frontend/src/hooks/fetch/useRequest';
import { requestGitHostTokens } from 'explorviz-frontend/src/utils/git-host-token-requests';

export default function Settings() {
  const { data: apiTokens, reload } = useRequest(requestGitHostTokens);

  return (
    <div className="eviz-page">
      <header className="eviz-page-header">
        <h1 className="eviz-page-title">Settings</h1>
      </header>
      <ApiTokenSelection apiTokens={apiTokens ?? []} refreshRoute={reload} />
    </div>
  );
}
