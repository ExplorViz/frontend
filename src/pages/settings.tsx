import ApiTokenSelection from 'explorviz-frontend/src/components/landscapes/api-token-selection';
import useRequest from 'explorviz-frontend/src/hooks/fetch/useRequest';
import { requestGitHostTokens } from 'explorviz-frontend/src/utils/git-host-token-requests';

export default function Settings() {
  const { data: apiTokens, reload } = useRequest(requestGitHostTokens);

  return (
    <div className={'container overflow-auto mt-5 mb-5 d-flex flex-column flex-1'}>
      <h4 className={'text-center mt-4 mb-3'}>Settings</h4>
      <div className={'d-flex flex-row justify-content-center overflow-auto'}>
        <ApiTokenSelection apiTokens={apiTokens ?? []} refreshRoute={reload} />
      </div>
    </div>
  );
}
