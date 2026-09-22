import { IoAdapter } from '@nestjs/platform-socket.io';
import { Server, ServerOptions } from 'socket.io';


export const SOCKET_PING_INTERVAL_MS = 10000;
export const SOCKET_PING_TIMEOUT_MS = 10000;

export class PresenceIoAdapter extends IoAdapter {
    createIOServer(port: number, options?: ServerOptions): Server {
        return super.createIOServer(port, { ...options, pingInterval: SOCKET_PING_INTERVAL_MS, pingTimeout: SOCKET_PING_TIMEOUT_MS });
    }
}
