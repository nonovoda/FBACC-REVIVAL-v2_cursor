export const noop = () => {};

export const safeRemoveNode = (node) => {
  if (node && node.parentNode) {
    node.parentNode.removeChild(node);
  }
};

export const copyToClipboard = async (text) => {
  const value = String(text ?? '');
  if (!value) {
    return false;
  }

  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(value);
    return true;
  }

  const textarea = document.createElement('textarea');
  textarea.value = value;
  textarea.setAttribute('readonly', 'readonly');
  textarea.style.position = 'fixed';
  textarea.style.left = '-9999px';
  document.body.appendChild(textarea);
  textarea.select();
  const ok = document.execCommand('copy');
  document.body.removeChild(textarea);
  return ok;
};
