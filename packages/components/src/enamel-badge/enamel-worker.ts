import { prepareLogo, type BadgeJob } from './enamel-material';

self.onmessage = ({ data }: MessageEvent<BadgeJob>) => {
  const { id, pixels, background } = data;
  try {
    const result = prepareLogo(pixels, background);
    const transfer: Transferable[] = [result.colors.buffer, result.outline.buffer];
    if (result.wires) transfer.push(result.wires.buffer);
    self.postMessage({ id, result }, { transfer });
  } catch {
    self.postMessage({ id });
  }
};
