// handlers/channel_post.js — reserved. Channel giveaway posts are published
// by tasks (S3); inbound channel posts are ignored in S2.

export default async function channelPostHandler() {
  return { ok: true, ignored: true };
}
