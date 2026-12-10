import { Encoder, Reflection, schema, t } from '@colyseus/schema';
import { act } from '@testing-library/react';
import {
  applyDistrictActions,
  applyHighlightAction,
  clearLandscapeState,
  replaceDistricts,
  type ScreenWallTileConfig,
} from 'explorviz-frontend/src/utils/collaboration/room-contract.generated';

/*
 * A stand-in for the collaboration service, at the boundary of `@colyseus/sdk`.
 * Install it in a test file with
 *
 *   vi.mock('@colyseus/sdk', async () => (await import('explorviz-frontend/tests/collaboration/fake-collaboration-service')).fakeColyseusSdk());
 *
 * and reset `fakeCollaborationService` before each test.
 *
 * The rules of a Room (codes, colors, Host, limits) belong to the service and
 * are tested there; this fake only seats people and lets a test change the
 * Room's state and see the client side follow, as the real SDK would.
 * Messages a client sends wait in the Room until the test calls
 * `handleMessages()`; the handlers there use the contract's own functions.
 *
 * The state schema mirrors the service's `src/contract/state.ts`. Extend both
 * together; the generated `CollaborationState` type checks the snapshot side.
 */

const Participant = schema(
  {
    name: t.string(),
    color: t.string(),
    muted: t.boolean().default(false),
    spectating: t.string().default(''),
    immersiveEntityId: t.string().default(''),
    tile: t.number().default(-1),
  },
  'Participant'
);
const ChatEntry = schema(
  {
    id: t.string(),
    kind: t.string(),
    authorId: t.string(),
    authorName: t.string(),
    authorColor: t.string(),
    text: t.string(),
    entityId: t.string().default(''),
    entityCount: t.number().default(0),
    position: t.array('number'),
    time: t.number(),
  },
  'ChatEntry'
);
const Districts = schema(
  {
    shared: t.boolean().default(true),
    closed: t.map('boolean'),
    hidden: t.map('boolean'),
    closedInverted: t.boolean().default(false),
    hiddenInverted: t.boolean().default(false),
    closedCities: t.map('boolean'),
  },
  'Districts'
);
const SharedPopup = schema({ sharedById: t.string(), sharedByName: t.string() }, 'SharedPopup');
const Annotation = schema(
  {
    id: t.number(),
    entityId: t.string().default(''),
    title: t.string().default(''),
    text: t.string().default(''),
    creatorName: t.string(),
    lastEditorName: t.string(),
  },
  'Annotation'
);
const ScreenWallTile = schema(
  { name: t.string(), width: t.number(), height: t.number(), diagonal: t.number(), x: t.number(), y: t.number() },
  'ScreenWallTile'
);
const ScreenWall = schema({ active: t.boolean().default(false), tiles: t.array(ScreenWallTile) }, 'ScreenWall');
const LayoutPlace = schema({ x: t.number(), z: t.number(), width: t.number(), depth: t.number() }, 'LayoutPlace');
const LayoutContainer = schema({ width: t.number(), places: t.map(LayoutPlace) }, 'LayoutContainer');
const Layout = schema({ options: t.map('string'), arrangement: t.map(LayoutContainer) }, 'Layout');
const CollaborationState = schema(
  {
    participants: t.map(Participant),
    hostId: t.string(),
    landscapeToken: t.string().default(''),
    roomName: t.string().default(''),
    landscapeName: t.string().default(''),
    visibility: t.string().default('public'),
    chat: t.array(ChatEntry),
    districts: Districts,
    highlights: t.map('string'),
    popups: t.map(SharedPopup),
    annotations: t.map(Annotation),
    screenWall: ScreenWall,
    layout: Layout,
  },
  'CollaborationState'
);
type ServerState = InstanceType<typeof CollaborationState>;

/** One of the Room's District maps (id to `true`) with its inversion flag, seen as a set of ids (as the service does). */
function asIdSet(districts: ServerState['districts'], which: 'closed' | 'hidden') {
  const map = districts[which];
  const flag = which === 'closed' ? 'closedInverted' : 'hiddenInverted';
  return {
    add: (id: string) => map.set(id, true),
    delete: (id: string) => map.delete(id),
    clear: () => map.clear(),
    get inverted() {
      return districts[flag];
    },
    set inverted(value: boolean) {
      districts[flag] = value;
    },
  };
}
const asIdSets = (districts: ServerState['districts']) => ({
  closed: asIdSet(districts, 'closed'),
  hidden: asIdSet(districts, 'hidden'),
  closedCities: {
    add: (id: string) => districts.closedCities.set(id, true),
    delete: (id: string) => districts.closedCities.delete(id),
    clear: () => districts.closedCities.clear(),
  },
});

/** How the service handles each client message (from the sender's session id); extend together with `ClientMessages`. */
const MESSAGE_HANDLERS: Record<string, (state: ServerState, payload: any, from: string) => void> = {
  // As the service: Host only; clears everything tied to the old Landscape.
  switchLandscape: (state, { landscapeToken, landscapeName }, from) => {
    if (from !== state.hostId || !landscapeToken || landscapeToken === state.landscapeToken) return;
    state.landscapeToken = landscapeToken;
    state.landscapeName = landscapeName ?? '';
    clearLandscapeState(state);
  },
  // As the service: the layout is the Host's to decide.
  layoutOptions: (state, { options }, from) => {
    if (from !== state.hostId) return;
    state.layout.options.clear();
    for (const [id, value] of Object.entries(options as Record<string, string>)) state.layout.options.set(id, value);
  },
  layoutRecompute: (state, _payload, from) => {
    if (from === state.hostId) state.layout.arrangement.clear();
  },
  layoutArrangement: (state, { containers }, from) => {
    if (from !== state.hostId) return;
    for (const [containerId, { width, places }] of Object.entries(
      containers as Record<string, { width: number; places: Record<string, number[]> }>
    )) {
      let container = state.layout.arrangement.get(containerId);
      if (!container) {
        container = new LayoutContainer();
        state.layout.arrangement.set(containerId, container);
      }
      container.width = width;
      for (const [childId, [x, z, placeWidth, depth]] of Object.entries(places)) {
        container.places.set(childId, new LayoutPlace({ x, z, width: placeWidth, depth }));
      }
    }
  },
  // As the service: the first to share a popup is recorded; anyone closes it.
  sharePopup: (state, { entityId }, from) => {
    const sharer = state.participants.get(from);
    if (!sharer || state.popups.has(entityId)) return;
    state.popups.set(entityId, new SharedPopup({ sharedById: from, sharedByName: sharer.name }));
  },
  closePopup: (state, { entityId }) => {
    state.popups.delete(entityId);
  },
  districts: (state, actions) => {
    if (!state.districts.shared) return;
    applyDistrictActions(asIdSets(state.districts), actions);
  },
  highlights: (state, action, from) => applyHighlightAction(state.highlights, from, action),
  // As the service, which only passes it to the other Participants (use `deliver` for that).
  presence: () => undefined,
  // As the service, which also passes it to the other Participants (use `deliver` for that).
  ping: (state, { entityId = '', position }, from) => {
    const pinger = state.participants.get(from);
    if (!pinger) return;
    state.chat.push(
      new ChatEntry({
        id: `ping-${state.chat.length + 1}`,
        kind: 'ping',
        authorId: from,
        authorName: pinger.name,
        authorColor: pinger.color,
        text: entityId ? `Pinged ${entityId}` : 'Pinged position',
        entityId,
        position,
        time: Date.now(),
      })
    );
  },
  // Without the service's Host check.
  districtSharing: (state, { shared, districts }) => {
    if (shared && !state.districts.shared) replaceDistricts(asIdSets(state.districts), districts);
    state.districts.shared = shared;
  },
  // As the service, without its payload checks.
  annotationEdit: (state, { id, title, text }, from) => {
    const annotation = state.annotations.get(String(id));
    if (!annotation) return;
    Object.assign(annotation, { title, text, lastEditorName: state.participants.get(from)?.name ?? 'Unknown' });
  },
  annotationRemove: (state, { id }) => {
    state.annotations.delete(String(id));
  },
};

/**
 * How the service answers requests that change the Room's state at once
 * (from the sender's session id), unless a test answers the type itself with
 * `FakeServerRoom.answer`. The return value is the response.
 */
const REQUEST_HANDLERS: Record<string, (state: ServerState, payload: any, from: string) => unknown> = {
  // As the service, without its payload checks: one annotation per entity, ids never reused.
  annotationAdd: (state, { entityId, title, text }, from) => {
    const existing = entityId ? [...state.annotations.values()].find((a) => a.entityId === entityId) : undefined;
    if (existing) return { id: existing.id };
    const id = Math.max(0, ...[...state.annotations.values()].map((a) => a.id)) + 1;
    const name = state.participants.get(from)?.name ?? 'Unknown';
    state.annotations.set(
      String(id),
      new Annotation({ id, entityId: entityId ?? '', title, text, creatorName: name, lastEditorName: name })
    );
    return { id };
  },
};

/**
 * How the fake Room answers a `request`: return a refusal reason to reject
 * it (as the service's `ctx.reject(reason)` does), or nothing to resolve it.
 */
export type FakeRequestHandler = (sessionId: string, payload: any) => string | void;

/** A refusal as the SDK reports it: an error with the service's error code. */
class FakeServerError extends Error {
  constructor(
    readonly code: number,
    message: string
  ) {
    super(message);
    this.name = 'ServerError';
  }
}

const PALETTE = ['#e6194b', '#3cb44b', '#4363d8', '#f58231'];

/** The client side of one connection, shaped like the SDK's `Room` as far as the frontend uses it. */
export class FakeClientRoom {
  // As in the SDK: the decoder is built from the service's reflection, so until the first full
  // state arrives, `state` has no fields at all.
  private readonly decoder: ReturnType<typeof Reflection.decode>;
  private readonly leaveListeners: ((code: number) => void)[] = [];
  private readonly messageListeners = new Map<string, ((payload: any) => void)[]>();
  private readonly stateListeners: ((state: unknown) => void)[] = [];
  private readonly dropListeners: (() => void)[] = [];
  private readonly reconnectListeners: (() => void)[] = [];
  get serializer() {
    return { decoder: this.decoder };
  }
  /** The messages that reached the service. */
  readonly sent: { type: string; payload: unknown }[] = [];
  /** As in the SDK: how many messages sent while the connection is down are kept for after the reconnect. */
  readonly reconnection = { maxEnqueuedMessages: 10 };
  /** True while the connection is down and the SDK retries. */
  dropped = false;
  private enqueued: { type: string; payload: unknown }[] = [];
  private missedPatches: Uint8Array[] = [];
  /** True between joining and the first full state, a moment the SDK resolves `create`/`joinById` in. */
  private awaitingFirstState = false;

  constructor(
    readonly server: FakeServerRoom,
    readonly sessionId: string
  ) {
    this.decoder = Reflection.decode(Reflection.encode(server.encoder));
  }

  get roomId() {
    return this.server.code;
  }

  get state() {
    return this.decoder.state;
  }

  receive(bytes: Uint8Array) {
    if (this.dropped || this.awaitingFirstState) {
      // A copy: the encoder reuses its buffer for the next patch.
      this.missedPatches.push(bytes.slice());
      return;
    }
    this.decoder.decode(bytes);
    for (const listener of [...this.stateListeners]) listener(this.state);
  }

  onStateChange(listener: (state: unknown) => void) {
    this.stateListeners.push(listener);
  }

  onLeave(listener: (code: number) => void) {
    this.leaveListeners.push(listener);
    return () => this.leaveListeners.splice(this.leaveListeners.indexOf(listener), 1);
  }

  onDrop(listener: () => void) {
    this.dropListeners.push(listener);
  }

  onReconnect(listener: () => void) {
    this.reconnectListeners.push(listener);
  }

  send(type: string, payload?: unknown) {
    if (this.dropped) {
      // Like the SDK: kept for after the reconnect, oldest dropped beyond the limit.
      this.enqueued.push({ type, payload });
      if (this.enqueued.length > this.reconnection.maxEnqueuedMessages) this.enqueued.shift();
      return;
    }
    this.sent.push({ type, payload });
    this.server.inbox.push({ from: this.sessionId, type, payload });
  }

  /** The network drops the connection; the SDK starts retrying (close code 1006). */
  drop() {
    act(() => {
      this.dropped = true;
      for (const listener of [...this.dropListeners]) listener();
    });
  }

  /** Seated, but the full state is still on its way. */
  holdFirstState() {
    this.awaitingFirstState = true;
  }

  /** The first full state (and every patch since) arrives. */
  deliverFirstState() {
    act(() => {
      this.awaitingFirstState = false;
      for (const patch of this.missedPatches.splice(0)) this.receive(patch);
    });
  }

  /** A retry succeeds: the client catches up on the Room's state and sends what it kept. */
  reconnect() {
    act(() => {
      this.dropped = false;
      for (const patch of this.missedPatches.splice(0)) this.receive(patch);
      for (const { type, payload } of this.enqueued.splice(0)) this.send(type, payload);
      for (const listener of [...this.reconnectListeners]) listener();
    });
  }

  onMessage(type: string, listener: (payload: any) => void) {
    const listeners = this.messageListeners.get(type) ?? [];
    this.messageListeners.set(type, [...listeners, listener]);
    return () => {
      this.messageListeners.set(
        type,
        (this.messageListeners.get(type) ?? []).filter((l) => l !== listener)
      );
    };
  }

  /** The service sends this client a message. */
  deliver(type: string, payload: unknown) {
    for (const listener of this.messageListeners.get(type) ?? []) listener(payload);
  }

  /**
   * Recorded in `sent` like `send`; answered by the handler the test gave
   * `FakeServerRoom.answer`, else by the fake's own request handler.
   */
  async request(type: string, payload?: unknown) {
    if (this.dropped) throw new Error('The fake does not model requests while the connection is down.');
    this.sent.push({ type, payload });
    if (!this.server.answers(type) && REQUEST_HANDLERS[type]) {
      let response: unknown;
      this.server.update((state) => (response = REQUEST_HANDLERS[type](state, payload, this.sessionId)));
      return response;
    }
    const reason = this.server.handle(this.sessionId, type, payload);
    if (reason !== undefined) throw Object.assign(new Error('request rejected'), { name: 'rejected', reason });
  }

  async leave(consented = true) {
    this.server.remove(this.sessionId);
    this.closed(consented ? 4000 : 1000);
    return 4000;
  }

  /** The connection ended (consented leave is 4000). */
  closed(code: number) {
    for (const listener of [...this.leaveListeners]) listener(code);
  }
}

/** The service side of one Room. */
export class FakeServerRoom {
  readonly state: ServerState = new CollaborationState();
  readonly encoder = new Encoder(this.state);
  readonly clients = new Map<string, FakeClientRoom>();
  /** Messages sent by clients and not yet handled. */
  readonly inbox: { from: string; type: string; payload: any }[] = [];
  private readonly handlers = new Map<string, FakeRequestHandler>();
  private chatEntries = 0;

  constructor(readonly code: string) {}

  /** Answer requests of this type with the handler; unanswered types resolve without effect. */
  answer(type: string, handler: FakeRequestHandler) {
    this.handlers.set(type, handler);
  }

  answers(type: string) {
    return this.handlers.has(type);
  }

  handle(sessionId: string, type: string, payload: unknown) {
    return this.handlers.get(type)?.(sessionId, payload) ?? undefined;
  }

  /** Adds a chat entry (a message unless `kind` says otherwise); call it inside `update`. */
  appendChatEntry(entry: {
    kind?: string;
    authorId: string;
    authorName: string;
    authorColor?: string;
    text: string;
    entityId?: string;
    entityCount?: number;
    position?: number[];
  }) {
    this.state.chat.push(
      new ChatEntry({
        kind: 'message',
        authorColor: '',
        ...entry,
        id: `entry-${++this.chatEntries}`,
        time: Date.now(),
      })
    );
  }

  /** Adds an annotation as if a Participant had made it; call it inside `update`. */
  putAnnotation(annotation: { id: number; entityId: string; title?: string; text?: string; creatorName: string }) {
    this.state.annotations.set(
      String(annotation.id),
      new Annotation({ title: '', text: '', lastEditorName: annotation.creatorName, ...annotation })
    );
  }

  /** Sets the Screen Wall's Tiles (the service would also assign `tile` by name); call it inside `update`. */
  putScreenWallTiles(tiles: ScreenWallTileConfig[]) {
    this.state.screenWall.tiles.clear();
    for (const tile of tiles) this.state.screenWall.tiles.push(new ScreenWallTile(tile));
  }

  seat(sessionId: string, name: string, holdFirstState = false) {
    const client = new FakeClientRoom(this, sessionId);
    if (holdFirstState) client.holdFirstState();
    this.clients.set(sessionId, client);
    if (this.state.participants.size === 0) this.state.hostId = sessionId;
    this.state.participants.set(
      sessionId,
      new Participant({ name, color: PALETTE[this.state.participants.size % PALETTE.length] })
    );
    client.receive(this.encoder.encodeAll());
    this.broadcast();
    return client;
  }

  /** The Participant leaves for good; as in the service, their highlights go. */
  remove(sessionId: string) {
    this.clients.delete(sessionId);
    this.state.participants.delete(sessionId);
    applyHighlightAction(this.state.highlights, sessionId, { type: 'unhighlightAll' });
    this.broadcast();
  }

  /** Change the state, then send the patch to every client. */
  update(change: (state: ServerState) => void) {
    act(() => {
      change(this.state);
      this.broadcast();
    });
  }

  /** The service handles every message sent so far, in order, and sends the resulting patch. */
  handleMessages() {
    this.update((state) => {
      for (const { from, type, payload } of this.inbox.splice(0)) {
        const handle = MESSAGE_HANDLERS[type];
        if (!handle) throw new Error(`The fake service has no handler for "${type}" messages.`);
        handle(state, payload, from);
      }
    });
  }

  private broadcast() {
    const patch = this.encoder.encode();
    for (const client of this.clients.values()) client.receive(patch);
    this.encoder.discardChanges();
  }
}

class FakeCollaborationService {
  readonly rooms = new Map<string, FakeServerRoom>();
  /** Every `create` and `joinById` call, in order. */
  readonly requests: {
    method: 'create' | 'joinById';
    roomName?: string;
    code?: string;
    options: any;
    /** The login token the client carried (`client.auth.token`). */
    token?: string;
  }[] = [];
  endpoint: string | undefined;
  private refusal: FakeServerError | undefined;
  private holdNextFirstState = false;
  private sessions = 0;
  private codes = 0;

  /** The next `create` or `joinById` is refused with this error code. */
  refuseNext(code: number, message = 'refused') {
    this.refusal = new FakeServerError(code, message);
  }

  /** The next `create` or `joinById` resolves before its first full state (call `deliverFirstState`). */
  holdFirstStateOfNextEntry() {
    this.holdNextFirstState = true;
  }

  private takeHold() {
    const hold = this.holdNextFirstState;
    this.holdNextFirstState = false;
    return hold;
  }

  /** A Room someone else created. */
  openRoom(code: string, creatorName = 'Someone') {
    const room = new FakeServerRoom(code);
    this.rooms.set(code, room);
    room.seat(this.nextSessionId(), creatorName);
    return room;
  }

  async create(roomName: string, options: any, token?: string) {
    this.requests.push({ method: 'create', roomName, options, token });
    this.throwRefusal();
    const room = new FakeServerRoom(`ROOM${String(++this.codes).padStart(2, '0')}`);
    this.rooms.set(room.code, room);
    // As the service: the creator's choices for the Room.
    room.state.roomName = options.roomName ?? '';
    room.state.visibility = options.visibility === 'code' ? 'code' : 'public';
    const creator = room.seat(this.nextSessionId(), options.name, this.takeHold());
    // As the service: the creator's highlights become theirs.
    room.update((state) => {
      for (const entityId of options.startingState?.highlights ?? []) state.highlights.set(entityId, creator.sessionId);
      // As the service: the creator's layout options become the Room's.
      for (const [id, value] of Object.entries(
        (options.startingState?.layoutOptions ?? {}) as Record<string, string>
      )) {
        state.layout.options.set(id, value);
      }
    });
    return creator;
  }

  async joinById(code: string, options: any, token?: string) {
    this.requests.push({ method: 'joinById', code, options, token });
    this.throwRefusal();
    const room = this.rooms.get(code);
    if (!room) throw new FakeServerError(522, `room "${code}" not found`);
    return room.seat(this.nextSessionId(), options.name, this.takeHold());
  }

  reset() {
    this.rooms.clear();
    this.requests.length = 0;
    this.refusal = undefined;
    this.holdNextFirstState = false;
    this.endpoint = undefined;
    this.codes = 0;
    this.sessions = 0;
  }

  private throwRefusal() {
    const refusal = this.refusal;
    this.refusal = undefined;
    if (refusal) throw refusal;
  }

  private nextSessionId() {
    return `session-${++this.sessions}`;
  }
}

export const fakeCollaborationService = new FakeCollaborationService();

/** The parts of `@colyseus/sdk` the frontend uses, with its `Client` talking to the fake service. */
export function fakeColyseusSdk() {
  const service = fakeCollaborationService;
  class Client {
    readonly auth: { token: string | undefined } = { token: undefined };
    /** Like the SDK, an empty token is not sent. */
    private sentToken() {
      return this.auth.token || undefined;
    }
    constructor(endpoint: string) {
      service.endpoint = endpoint;
    }
    create(roomName: string, options: any) {
      return service.create(roomName, options, this.sentToken());
    }
    joinById(code: string, options: any) {
      return service.joinById(code, options, this.sentToken());
    }
  }
  return { Client };
}
