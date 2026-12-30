import { createSocket } from 'node:dgram';
import { networkInterfaces } from 'node:os';

const PORT = 3478;
const ASKS = 0x0001;
const ANSWERS = 0x0101;
const MAPPED_ADDRESS = 0x0020;
const COOKIE = [0x21, 0x12, 0xa4, 0x42];
const FOUR_NUMBERS = /(?<![\d.])(?:\d{1,3}\.){3}\d{1,3}(?![\d.])/g;
const SIX_PARTS = /(?<![0-9a-f:])(?:[0-9a-f]{0,4}:){3,7}[0-9a-f]{1,4}(?![0-9a-f:])/gi;
const EMPTY = new Set(['0.0.0.0', '::']);

export const ownAddress = () => Object.values(networkInterfaces()).flat().find(({ family, internal }) => family === 'IPv4' && !internal)?.address ?? '127.0.0.1';

export async function listenForCalls() {
  const socket = createSocket('udp4');
  const heard = [];
  socket.on('message', (message, { address, port }) => {
    if (message.length < 20 || message.readUInt16BE(0) !== ASKS) return;
    heard.push(address);
    const reply = Buffer.alloc(32);
    reply.writeUInt16BE(ANSWERS, 0);
    reply.writeUInt16BE(12, 2);
    message.copy(reply, 4, 4, 20);
    reply.writeUInt16BE(MAPPED_ADDRESS, 20);
    reply.writeUInt16BE(8, 22);
    reply.writeUInt8(1, 25);
    reply.writeUInt16BE(port ^ ((COOKIE[0] << 8) | COOKIE[1]), 26);
    address.split('.').forEach((part, index) => reply.writeUInt8(Number(part) ^ COOKIE[index], 28 + index));
    socket.send(reply, port, address);
  });
  await new Promise((done, fail) => { socket.once('error', fail); socket.bind(PORT, done); });
  return { heard, close: () => socket.close() };
}

const callFrom = (host) => `new Promise((done) => {
  const found = [];
  const call = new RTCPeerConnection({ iceServers: [{ urls: 'stun:${host}:${PORT}' }] });
  const end = () => { call.close(); done(JSON.stringify(found)); };
  call.createDataChannel('kite');
  call.onicecandidate = ({ candidate }) => { if (candidate?.candidate) found.push(candidate.candidate); };
  call.onicegatheringstatechange = () => { if (call.iceGatheringState === 'complete') end(); };
  call.createOffer().then((offer) => call.setLocalDescription(offer));
  setTimeout(end, 8000);
})`;

export function addressesIn(found) {
  return [...new Set([...(found.match(FOUR_NUMBERS) ?? []), ...(found.match(SIX_PARTS) ?? [])])].filter((address) => !EMPTY.has(address));
}

export async function tryCall(run, host = ownAddress()) {
  const listener = await listenForCalls();
  try {
    const found = String(await run(callFrom(host)) ?? 'the page gave no answer');
    return { asked: /^\[/.test(found), packets: listener.heard.length, addresses: addressesIn(found), found };
  } finally {
    listener.close();
  }
}

export const isTight = ({ asked, packets, addresses }) => asked && !packets && !addresses.length;
export const inWords = ({ packets, addresses, found }) => `${packets} packets, addresses: ${addresses.join(', ') || 'none'}, ${found.slice(0, 160)}`;
