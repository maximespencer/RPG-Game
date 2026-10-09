import { Injectable } from '@nestjs/common';
import { Server, Socket } from 'socket.io';

@Injectable()
export class SocketManagerService {
    private server: Server;

    setServer(server: Server) {
        this.server = server;
    }

    joinRoom(socket: Socket, roomId: string) {
        socket.join(roomId);
    }

    leaveRoom(socket: Socket, roomId: string) {
        socket.leave(roomId);
    }

    removeAllClients(roomId: string) {
        if (!this.server) return;
        this.server.socketsLeave(roomId);
    }

    emitToSocket<T>(socket: Socket, event: string, data: T) {
        if (!this.server) return;
        socket.emit(event, data);
    }

    emitToRoom<T>(roomId: string, event: string, data?: T) {
        if (!this.server) return;
        this.server.to(roomId).emit(event, data);
    }

    broadcast<T>(event: string, data: T) {
        if (!this.server) return;
        this.server.emit(event, data);
    }

    notifyClient(socketId: string, event: string, message: string) {
        if (!this.server) return;
        this.server.to(socketId).emit(event, message);
    }

    getSocketById(socketId: string): Socket | null {
        if (!this.server) return;
        const socket = this.server.sockets.sockets.get(socketId);
        return socket ?? null;
    }

    emitToRoomExcept<T>(roomId: string, excludedSocketIds: string[], event: string, data: T) {
        if (!this.server) return;
        this.server.to(roomId).except(excludedSocketIds).emit(event, data);
    }

    broadcastExcept<T>(excludedSocketId: string, event: string, data: T) {
        if (!this.server) return;
        this.server.except(excludedSocketId).emit(event, data);
    }

}
