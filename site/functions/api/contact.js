import { save, clip } from '../_save.js';
export const onRequestPost = (context) => save(context, 'contact', (b) => {
  const message = clip(b.message, 5000);
  return message ? { message } : null;
});
