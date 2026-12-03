function uncompressedLength(response) {
  const encoding = response.headers.get('content-encoding');
  const length = Number(response.headers.get('content-length'));
  if (encoding && encoding.trim().toLowerCase() !== 'identity') return null;
  return Number.isSafeInteger(length) && length > 0 ? length : null;
}

async function readBytes(response, receive) {
  if (response.body && typeof TransformStream === 'function') {
    const stream = response.body.pipeThrough(new TransformStream({
      transform(chunk, controller) {
        receive(chunk.byteLength);
        controller.enqueue(chunk);
      }
    }));
    return new Response(stream).arrayBuffer();
  }
  const bytes = await response.arrayBuffer();
  receive(bytes.byteLength);
  return bytes;
}

export async function downloadModelFiles(names, signal, onProgress) {
  let pendingHeaders = names.length;
  let hasUnknownLength = false;
  let total = 0;
  let loaded = 0;
  const report = () => {
    if (signal.aborted) return;
    const knowsLength = pendingHeaders === 0 && !hasUnknownLength && loaded <= total;
    onProgress(loaded, knowsLength ? total : null);
  };

  return Promise.all(names.map(async name => {
    const response = await fetch(new URL(name, import.meta.url), {signal});
    if (!response.ok) throw Error('Could not load ' + name);
    signal.throwIfAborted();
    // Fetch exposes decoded bytes. Encoded responses cannot use their wire length.
    const length = uncompressedLength(response);
    if (length === null) hasUnknownLength = true;
    else total += length;
    pendingHeaders--;
    if (pendingHeaders === 0) report();
    // Consume each response immediately so queued requests can start.
    return readBytes(response, size => {
      loaded += size;
      report();
    });
  }));
}
