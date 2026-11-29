# thinking-orbs (vendored)

The orb engine from `thinking-orbs` 0.3.2 by Jakub Antalik, MIT licence (see `LICENSE`). Copied here from the published package
(`dist/engine.es.js` as `engine.js`, its shared chunk as `core.js`) so that Alfred has no npm dependency on it.
`engine.d.ts` is our own typing of the few exports we use. Only the geometry is used; `web/src/components/Orb.tsx` paints it with
Alfred's own tinted painter.
Do not edit `engine.js` or `core.js`; to update, copy the new package files over them.
