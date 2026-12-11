# Semantic zoom is a view of one camera, decided by size on screen

Semantic zoom decides how much detail is drawn by how large things are on screen, walking the District tree from the Cities down, and the Districts it collapses are the person's own view, like the camera itself. They are drawn as closed and their communication is merged, but they are never part of the closed Districts that live in the Room or a Snapshot, and they never change the layout. We chose this over the previous design, which clustered entities with k-means, compared camera distances against hand-tuned thresholds and opened and closed the real Districts as the camera moved.

## Considered Options

- **Open and close the real Districts by camera distance** (the previous design): in a Room with District sharing on, every Participant's camera would change everyone's Districts, and "minimize closed Districts" would re-layout the city while zooming.
- **Spatial clusters (k-means) as the unit of detail**: clusters cut across Districts, so labels inside one District appeared at different moments, and clustering cost a worker run on every layout change.
- **Distance instead of size on screen**: ignores field of view and viewport size, so every landscape needed its own thresholds.

## Consequences

- Drawing reads the rendered Districts (`src/semantic-zoom/rendered-districts.ts`); exploration state, the Room, Snapshots and the layout keep reading the shown Districts.
- What the user closes stays closed; zoom only removes detail. "Open District" on a District that is only collapsed by zoom moves the camera closer instead.
- Highlighted entities (and the ends of a highlighted communication) keep their ancestors expanded.
- Two Participants in one Room can see different detail of the same Districts.
