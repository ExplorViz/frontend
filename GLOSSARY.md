# ExplorViz Frontend

Visualizes analyzed software systems as 3D code cities, combining static code analysis with runtime telemetry.

## Language

### Landscapes

**Landscape**:
An analyzed software system that a user creates, names, shares and explores.
_Avoid_: Landscape Token (as a name for the whole Landscape)

**Landscape Token**:
The identifier that Data Sources use to send data to a Landscape.

**Landscape Secret**:
The credential that Data Sources present together with the Landscape Token to be allowed to send data to a Landscape. Viewing a Landscape is governed by sharing, not by the Secret.

**Data Source**:
Anything that sends analysis data to a Landscape, identified by the Landscape Token, such as instrumented software (runtime analysis) or the code analyzer (static analysis).
_Avoid_: Collector, Exporter (as synonyms; they only pass data on)

**Snapshot**:
A saved state of a Landscape exploration (the selected data, camera position and exploration state, such as closed Districts and Cities, highlights and annotations) that can be reopened and shared.
_Avoid_: Snapshot Token

**Filter Preset**:
A named combination of all filter settings of the Filter panel that a person saves and applies again. Filter Presets are the person's own state, kept in their browser per Landscape and never shared with a Room; they can be exported to and imported from a file. A Snapshot carries the filter settings it was saved with, but not the Filter Presets.
_Avoid_: Saved filter, Filter profile, View (as names for the feature)

**Git Host Token**:
A user's credential for an external Git host, stored in ExplorViz.
_Avoid_: API Token, User API Token

### Collaboration

**Room**:
A shared exploration of one Landscape that people join with a room code.
_Avoid_: Lobby, Session

**Participant**:
A person in a Room.
_Avoid_: Player, User (a user who is not in a Room is not a Participant)

**Host**:
The Participant who may switch the Room's Landscape and District sharing, decide the Room's layout, mute and kick other Participants, and hand the Host right over.

**Room code**:
The six-character code that identifies a Room while it exists; people join a Room by entering it or by opening a room link (`/visualization?room=<code>`).
_Avoid_: Room ID, Lobby code

**District sharing**:
The Host's switch that decides whether opening and closing Districts and Cities acts on the Room (on, the default) or on each Participant's own view (off).

**Spectating**:
Following another Participant's camera.

**Presence**:
Where a Participant's camera is and the point it looks at, shown to the other Participants as a marker in the Participant's color.
_Avoid_: Avatar (the VR avatars are a different thing), Cursor

**Screen Wall**:
A Room's arrangement of monitors, configured by the Host, whose browsers together show the Host's view enlarged into one continuous picture.
_Avoid_: Monitor configuration, Spectate configuration, Multi-monitor setup

**Tile**:
One monitor of a Screen Wall, shown by one browser window, which is one Participant; it belongs to the Participant with its display name.
_Avoid_: Device, Projector, Monitor (for the configured part)

### Time

**Timestamp**:
A fixed point in time on a Landscape's runtime timeline, placed at a regular interval (e.g. every 10 seconds); each Timestamp starts the Time Window that lasts until the next one.

**Time Window**:
A stretch of time with a start and an end, such as the interval between two Timestamps or the duration of a trace or span. A trace belongs to the Time Window between two Timestamps in which it starts.
_Avoid_: Timestamp (for anything that has a duration)

**Commit**:
A version of an analyzed repository's code. A Landscape's runtime data belongs to at most one Commit per repository, and usually is not attributed to any.

**Star**:
A person's mark on a Commit or Timestamp as interesting, with an optional note. Stars are the person's own state, kept in their browser per Landscape and never shared with a Room. A starred Timestamp stays starred when the bucket size changes: it is shown on the Timestamp whose Time Window contains it.
_Avoid_: Bookmark, Favorite, Pin

**Telemetry Metric**:
A number derived from the telemetry of a Building within the loaded Time Window, such as its number of spans, traces, logs or runtime metrics. A Building without telemetry in that Time Window counts zero.
_Avoid_: Runtime metric (that is a metric the analyzed software itself reports, e.g. its memory usage)

### Traces

**Trace**:
The record of one request through the analyzed system, made of Spans. The Trace Player steps through the Spans of one Trace and shows them in the city.

**Span**:
One operation within a Trace, such as handling a request or calling a function, carried out by one Building or, if the landscape has no Building for it, by the City of its service. A Span is called by its parent Span.

**Entry Span**:
The root Span of a Trace, where the Trace enters the Landscape. If it handles a request from elsewhere (span kind server or consumer), the Trace has an External Caller; otherwise the Trace starts within the service, e.g. as a scheduled job.
_Avoid_: Entrypoint (except as the field name of the API)

**Origin**:
What is known about the External Caller of a Trace, such as the request, the client address and the user agent, as recorded by the collector.

**External Caller**:
Whatever sent the request that started a Trace from outside the Landscape, such as a browser, a script or a third-party system. It is not part of the Landscape and is drawn only while the Trace Player shows the Trace.

### City metaphor

**City**:
The top-level unit of the analyzed system, such as a service or a repository, depending on what the analysis produced.
_Avoid_: Application, Foundation, Service and Repository (as synonyms; each is one kind of City); Node (a legacy term for hosts, which are not part of the model)

**Building**:
A leaf element of the analyzed system, such as a source file, an HTTP endpoint or a database table; its type states which.
_Avoid_: Class, Clazz, File (as a synonym; a file is one kind of Building)

**District**:
A grouping of Buildings and nested Districts within a City, such as a package, a directory or an endpoint path segment, depending on what the analysis grouped by.
_Avoid_: Package, Component (as synonyms; a package is one kind of District)

**Minimized District**:
A closed District that is shown only as large as its label, instead of keeping the room of its contents. Closed Districts are minimized while the filter option "Minimize closed districts" is ticked in Remove mode.

**Semantic Zoom**:
Showing more detail the closer the camera is, decided by how large things are on screen: Districts that are small on screen are collapsed, labels appear once readable, and overlapping labels are thinned out by importance. It is the person's own view, never the Room's (see ADR 0007).
_Avoid_: Clustering, LOD (as names for the feature)

**Zoom-collapsed District**:
A District that Semantic Zoom draws as closed because it is small on screen, while it stays open in the exploration state; communication of its Buildings is shown as communication of the District. It never changes the layout and is never minimized.
_Avoid_: Auto-closed District

**Closed City**:
A City shown as one block that stands in for its Districts and Buildings; communication of its Buildings is shown as communication of the City. Its Districts keep their own open or closed state, which is back once the City is opened.

**Minimized City**:
A Closed City that is shown only as large as its label, instead of keeping the room of its contents. Closed Cities are minimized while the filter option "Minimize closed cities" is ticked in Remove mode.

**Web View**:
A web page embedded next to a City (e.g., the running application's UI), opened from the context menu of the City's foundation.
_Avoid_: Embedded Browser, iFrame (as names for the feature)

### Visualization page

**Left panel**:
The panel docked to the left of the canvas that shows one of Filter, Search, Trace Player, Repo Analysis or K8s Diagrams, opened with the buttons on the left of the navbar.

**Right panel**:
The panel docked to the right of the canvas that shows one of Entity Config, Collaboration, Extension, Snapshot or Settings, opened with the buttons on the right of the navbar.
