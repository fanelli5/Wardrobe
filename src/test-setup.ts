import { Blob as NodeBlob } from 'node:buffer';
// fake-indexeddb clones values with structuredClone, which only round-trips Node's own Blob.
globalThis.Blob = NodeBlob as unknown as typeof Blob;
import 'fake-indexeddb/auto';
import '@testing-library/react';

// jsdom Blobs are not Node Blobs, so Node's URL.createObjectURL rejects them.
let urlN = 0;
URL.createObjectURL = () => `blob:test/${++urlN}`;
URL.revokeObjectURL = () => {};
