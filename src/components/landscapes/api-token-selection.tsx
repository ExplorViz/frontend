import { PlusIcon, TrashIcon } from '@primer/octicons-react';
import { format } from 'date-fns';
import { ApiToken, createGitHostToken, deleteGitHostToken } from 'explorviz-frontend/src/utils/git-host-token-requests';
import convertDate from 'explorviz-frontend/src/utils/datetime/convert-date';
import SortableHeader from 'explorviz-frontend/src/components/ui/sortable-header';
import React, { useState } from 'react';
import { Button, Modal, OverlayTrigger, Tooltip } from 'react-bootstrap';

const today: string = format(new Date().getTime() + 86400 * 1000, 'yyyy-MM-dd');

interface ApiTokenSelectionArgs {
  apiTokens: ApiToken[];
  refreshRoute(): void;
}

export default function ApiTokenSelection({ apiTokens, refreshRoute }: ApiTokenSelectionArgs) {
  const [sortProperty, setSortProperty] = useState<string>('createdAt');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const [createToken, setCreateToken] = useState<boolean>(false);
  const [name, setName] = useState<string>('');
  const [expDate, setExpDate] = useState<number | null>(null);
  const [token, setToken] = useState<string>('');
  const [hostUrl, setHostUrl] = useState<string>('');
  const [saveBtnDisabled, setSaveBtnDisabled] = useState<boolean>(true);

  const sortedApiTokens = [...apiTokens].sort((a, b) => {
    const aValue = a[sortProperty as keyof ApiToken];
    const bValue = b[sortProperty as keyof ApiToken];

    if (aValue === undefined || bValue === undefined) {
      return 0;
    }

    return sortOrder === 'asc' ? (aValue > bValue ? 1 : -1) : aValue < bValue ? 1 : -1;
  });

  const sortBy = (property: keyof ApiToken) => {
    if (property === sortProperty) {
      if (sortOrder === 'asc') {
        setSortOrder('desc');
      } else {
        setSortOrder('asc');
      }
    } else {
      setSortOrder('asc');
      setSortProperty(property);
    }
  };

  const deleteApiToken = async (apiToken: ApiToken) => {
    await deleteGitHostToken(apiToken.token, apiToken.uid);
    if (localStorage.getItem('gitAPIToken') !== null) {
      if (localStorage.getItem('gitAPIToken') === JSON.stringify(apiToken)) {
        localStorage.removeItem('gitAPIToken');
        localStorage.removeItem('gitProject');
      }
    }
    refreshRoute();
  };

  const closeMenu = () => {
    reset();
    setCreateToken(false);
  };

  const createApiToken = async () => {
    await createGitHostToken(name, token, hostUrl, expDate);
    reset();
    refreshRoute();
  };

  const reset = () => {
    setName('');
    setExpDate(null);
    setToken('');
    setCreateToken(false);
    setHostUrl('');
  };

  const updateName = (event: React.InputEvent<HTMLInputElement>) => {
    const target: HTMLInputElement = event.target as HTMLInputElement;
    setName(target.value);
    canSaveToken();
  };

  const updateToken = (event: React.InputEvent<HTMLInputElement>) => {
    const target: HTMLInputElement = event.currentTarget;
    setToken(target.value);
    canSaveToken();
  };

  const updateHostUrl = (event: React.InputEvent<HTMLInputElement>) => {
    const target: HTMLInputElement = event.currentTarget;
    setHostUrl(target.value);
    canSaveToken();
  };

  const updateExpDate = (event: React.InputEvent<HTMLInputElement>) => {
    const target: HTMLInputElement = event.currentTarget;
    const date = convertDate(target.value);
    setExpDate(date);
  };

  const canSaveToken = () => {
    if (token !== '' && name !== '' && hostUrl !== '') {
      setSaveBtnDisabled(false);
    } else {
      setSaveBtnDisabled(true);
    }
  };

  const formatDate = (date: number, showMin: boolean): string => {
    if (date === 0) {
      return '-';
    } else if (showMin) {
      return format(new Date(date), 'dd/MM/yyyy, HH:mm');
    } else return format(new Date(date), 'dd/MM/yyyy');
  };

  const sortOrderOf = (property: keyof ApiToken) => (sortProperty === property ? sortOrder : undefined);

  return (
    <>
      <section className="eviz-card" aria-labelledby="api-token-selection-title">
        <header className="eviz-card-header">
          <h2 id="api-token-selection-title" className="eviz-card-title">
            API Tokens
          </h2>
          <span className="eviz-badge">{apiTokens.length}</span>
          <button type="button" className="eviz-button primary" onClick={() => setCreateToken(true)}>
            <PlusIcon size="small" />
            New API token
          </button>
        </header>
        <div className="eviz-table-scroll">
          <table className="eviz-table">
            <thead>
              <tr>
                <SortableHeader sortOrder={sortOrderOf('name')} onSort={() => sortBy('name')}>
                  Name
                </SortableHeader>
                <th scope="col">API Token</th>
                <SortableHeader sortOrder={sortOrderOf('createdAt')} onSort={() => sortBy('createdAt')}>
                  Created
                </SortableHeader>
                <SortableHeader sortOrder={sortOrderOf('expires')} onSort={() => sortBy('expires')}>
                  Expires
                </SortableHeader>
                <th scope="col">
                  <span className="visually-hidden">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {sortedApiTokens.length > 0 ? (
                sortedApiTokens.map((apiToken) => (
                  <tr key={apiToken.token}>
                    <th scope="row">{apiToken.name}</th>
                    <td className="eviz-table-mono">{apiToken.token}</td>
                    <td className="eviz-table-secondary">{formatDate(apiToken.createdAt, true)}</td>
                    <td className="eviz-table-secondary">{formatDate(apiToken.expires!, false)}</td>
                    <td className="eviz-table-actions">
                      <OverlayTrigger placement="bottom" overlay={<Tooltip>Delete API token</Tooltip>}>
                        <button
                          className="eviz-icon-button danger"
                          type="button"
                          aria-label={`Delete API token ${apiToken.name}`}
                          onClick={() => deleteApiToken(apiToken)}
                        >
                          <TrashIcon size="small" />
                        </button>
                      </OverlayTrigger>
                    </td>
                  </tr>
                ))
              ) : (
                <tr className="eviz-table-empty">
                  <td colSpan={5}>There are no saved API tokens.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
      <Modal show={createToken} onHide={closeMenu}>
        <Modal.Header closeButton>
          <Modal.Title>Create API Token</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <div className="mb-3">
            <label className="form-label" htmlFor="name">
              Name
            </label>
            <input id="name" className="form-control" onInput={(e) => updateName(e)} value={name} />
          </div>
          <div className="mb-3">
            <label className="form-label" htmlFor="token">
              API Token
            </label>
            <input id="token" className="form-control" onInput={(e) => updateToken(e)} value={token} />
          </div>
          <div className="mb-3">
            <label className="form-label" htmlFor="url">
              Host URL
            </label>
            <input
              id="url"
              className="form-control"
              placeholder="e.g.: https://git.<hostname>.<de/com...>"
              onInput={(e) => updateHostUrl(e)}
              value={hostUrl}
            />
          </div>
          <div>
            <label className="form-label" htmlFor="date">
              Expires (optional)
            </label>
            <input id="date" className="form-control" type="date" min={today} onInput={(e) => updateExpDate(e)} />
          </div>
        </Modal.Body>
        <Modal.Footer>
          <Button variant="outline-secondary" onClick={() => reset()}>
            Cancel
          </Button>
          <Button variant="primary" onClick={() => createApiToken()} disabled={saveBtnDisabled}>
            Save
          </Button>
        </Modal.Footer>
      </Modal>
    </>
  );
}
