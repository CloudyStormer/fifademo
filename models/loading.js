// Bundled asset sizes before HTTP content encoding. Update when replacing model files.
const modelFileBytes = {
  '627233654_Body_Colour.png': 203666,
  '627233654_Body_Normal.png': 654179,
  '627233654_Body_Normal.webp': 283118,
  '627233654_Body_Spec.png': 71948,
  '627233654_Boots_Colour.png': 363821,
  '627233654_Boots_Normal.png': 1291432,
  '627233654_Boots_Normal.webp': 591036,
  '627233654_Boots_Spec.png': 144613,
  '627233654_Hair_Colour.png': 513916,
  '627233654_Hair_Normal.png': 3935810,
  '627233654_Hair_Normal.webp': 2322690,
  '627233654_Hair_Spec.png': 218839,
  '627233654_Head_Colour.png': 1308870,
  '627233654_Head_Normal.png': 1094318,
  '627233654_Head_Normal.webp': 471704,
  '627233654_Head_Spec.png': 175637,
  '627233654_Scanned_mesh.png': 1542858,
  '627233654_sm_FootballKit_Colour.png': 257274,
  'avatar.fbx': 8129148,
  'player.sh': 5918832,
  'player.sh.gz': 3699322,
  'player.splat': 3945888,
  'scan.fbx': 17840076,
};

export function throwIfAborted(signal) {
  if (signal.aborted) throw signal.reason || new DOMException('The operation was aborted.', 'AbortError');
}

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
  let total = names.reduce((sum, name) => sum + modelFileBytes[name], 0);
  if (!Number.isSafeInteger(total) || total <= 0) throw Error('Missing model asset size');
  let loaded = 0;

  return Promise.all(names.map(async name => {
    const response = await fetch(new URL(name, import.meta.url), {signal});
    if (!response.ok) throw Error('Could not load ' + name);
    throwIfAborted(signal);
    // Fetch exposes decoded bytes. Keep the bundled size for encoded responses.
    const length = uncompressedLength(response);
    if (length !== null) total += length - modelFileBytes[name];
    // Consume each response immediately so queued requests can start.
    return readBytes(response, size => {
      loaded += size;
      if (!signal.aborted) onProgress(loaded, total);
    });
  }));
}
