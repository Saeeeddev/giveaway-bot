// Giveaway post intake (session S3; spec §8.2 step 3; QA H-10).
// Pure Node: extracts { file_id, file_unique_id, type, text, entities }
// from a Telegram Message. Entities are preserved verbatim.

const PHOTO_MAX = 10 * 1024 * 1024;
const MEDIA_MAX = 20 * 1024 * 1024;

function largestPhoto(photos) {
  if (!Array.isArray(photos) || photos.length === 0) return null;
  return photos.reduce((best, item) => {
    const area = (item.width || 0) * (item.height || 0);
    const bestArea = (best.width || 0) * (best.height || 0);
    return area >= bestArea ? item : best;
  });
}

/**
 * Pull the ready giveaway post out of a Message (text and/or media + caption).
 * @param {object} message
 * @returns {{ ok: true, post: object } | { ok: false, errorKey: string }}
 */
export function extractPost(message) {
  if (!message || typeof message !== 'object') {
    return { ok: false, errorKey: 'wiz.step3.errEmpty' };
  }

  let media = null;
  let fileSize = null;
  if (Array.isArray(message.photo) && message.photo.length > 0) {
    const photo = largestPhoto(message.photo);
    media = {
      file_id: photo.file_id,
      file_unique_id: photo.file_unique_id,
      type: 'photo',
    };
    fileSize = photo.file_size;
  } else if (message.video) {
    media = {
      file_id: message.video.file_id,
      file_unique_id: message.video.file_unique_id,
      type: 'video',
    };
    fileSize = message.video.file_size;
  } else if (message.animation) {
    media = {
      file_id: message.animation.file_id,
      file_unique_id: message.animation.file_unique_id,
      type: 'animation',
    };
    fileSize = message.animation.file_size;
  } else if (message.document) {
    media = {
      file_id: message.document.file_id,
      file_unique_id: message.document.file_unique_id,
      type: 'document',
    };
    fileSize = message.document.file_size;
  }

  const text =
    typeof message.text === 'string'
      ? message.text
      : typeof message.caption === 'string'
        ? message.caption
        : '';
  const entities = Array.isArray(message.entities)
    ? message.entities
    : Array.isArray(message.caption_entities)
      ? message.caption_entities
      : [];

  if (!media && text.length === 0) {
    return { ok: false, errorKey: 'wiz.step3.errEmpty' };
  }

  if (typeof fileSize === 'number') {
    const cap = media && media.type === 'photo' ? PHOTO_MAX : MEDIA_MAX;
    if (fileSize > cap) {
      return { ok: false, errorKey: 'wiz.step3.errMedia' };
    }
  }

  return {
    ok: true,
    post: {
      file_id: media ? media.file_id : null,
      file_unique_id: media ? media.file_unique_id : null,
      type: media ? media.type : 'text',
      text,
      entities: entities.map((entity) => ({ ...entity })),
    },
  };
}

/** Rich-message blocks that replay a stored post (entities kept on paragraph). */
export function postBlocks(post) {
  const blocks = [];
  if (!post) return blocks;
  if (post.type === 'photo' && post.file_id) {
    blocks.push({ type: 'photo', photo: { file_id: post.file_id } });
  } else if (post.type === 'video' && post.file_id) {
    blocks.push({ type: 'video', video: { file_id: post.file_id } });
  } else if (post.type === 'animation' && post.file_id) {
    blocks.push({ type: 'animation', animation: { file_id: post.file_id } });
  } else if (post.type === 'document' && post.file_id) {
    blocks.push({ type: 'document', document: { file_id: post.file_id } });
  }
  if (typeof post.text === 'string' && post.text.length > 0) {
    const paragraph = { type: 'paragraph', text: post.text };
    if (Array.isArray(post.entities) && post.entities.length > 0) {
      paragraph.entities = post.entities;
    }
    blocks.push(paragraph);
  }
  return blocks;
}
