import { createId } from '../id';

export function getDeviceId(): string {
  let deviceId = localStorage.getItem('loomfiction_device_id');
  if (!deviceId) {
    deviceId = createId();
    localStorage.setItem('loomfiction_device_id', deviceId);
  }
  return deviceId;
}