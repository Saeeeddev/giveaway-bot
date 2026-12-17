// L2 module-run test definitions (QA §2.2), keyed by QA test ID.
//
// Real definitions are added per phase (H-01 … H-10, E-01 … E-10, K-01 … K-12)
// and use the shape documented at the top of scripts/tgr.mjs.
//
// The two DEMO entries below prove the harness itself. They are marked
// `demo: true`, so scripts/tgr.mjs skips them automatically as soon as any
// non-demo definition exists.

export default {
  'DEMO-01': {
    demo: true,
    title: 'trivially true assertion',
    assert: [{ op: 'equals', actual: true, expected: true }],
  },
  'DEMO-02': {
    demo: true,
    title: 'marker-file assertion',
    assert: [
      {
        op: 'marker',
        path: 'tests/l2/fixtures/demo-marker.txt',
        contains: 'tgr-demo-marker',
      },
    ],
  },
};
