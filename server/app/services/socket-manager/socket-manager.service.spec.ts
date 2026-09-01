import { Test, TestingModule } from '@nestjs/testing';
import { Server, Socket } from 'socket.io';
import { SocketManagerService } from './socket-manager.service';

describe('SocketManagerService', () => {
  let service: SocketManagerService;
  let mockServer: Partial<Server>;

  beforeEach(async () => {
    mockServer = {
      to: jest.fn().mockReturnValue({ emit: jest.fn() }),
      emit: jest.fn(),
      except: jest.fn().mockReturnValue({ emit: jest.fn() }),
      socketsLeave: jest.fn(),
      sockets: {
        sockets: new Map<string, Socket>(),
      } as unknown as Server['sockets'],
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [SocketManagerService],
    }).compile();

    service = module.get<SocketManagerService>(SocketManagerService);
    (service as unknown as { server: Server }).server = mockServer as Server;
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('should set the server', () => {
    const mockServerInstance: Partial<Server> = { to: jest.fn() };
    service.setServer(mockServerInstance as Server);
    expect(service['server']).toBe(mockServerInstance);
  });

  it('should join a room', () => {
    const mockSocket = { join: jest.fn() } as unknown as Socket;
    service.joinRoom(mockSocket, 'room1');
    expect(mockSocket.join).toHaveBeenCalledWith('room1');
  });

  it('should leave a room', () => {
    const mockSocket = { leave: jest.fn() } as unknown as Socket;
    service.leaveRoom(mockSocket, 'room1');
    expect(mockSocket.leave).toHaveBeenCalledWith('room1');
  });

  it('should emit to socket when server is defined', () => {
    const mockSocket = { emit: jest.fn() } as unknown as Socket;
    service.emitToSocket(mockSocket, 'event', { data: 1 });
    expect(mockSocket.emit).toHaveBeenCalledWith('event', { data: 1 });
  });

  it('should not crash if emitToSocket called without server', () => {
    const serviceNoServer = new SocketManagerService();
    const mockSocket = { emit: jest.fn() } as unknown as Socket;
    expect(() => serviceNoServer.emitToSocket(mockSocket, 'event', {})).not.toThrow();
  });

  it('should emit to room', () => {
    const mockEmit = jest.fn();
    const mockServerInstance: Partial<Server> = {
      to: jest.fn().mockReturnValue({ emit: mockEmit }),
    };
    service.setServer(mockServerInstance as Server);

    service.emitToRoom('roomX', 'event', { val: 5 });

    expect(mockServerInstance.to).toHaveBeenCalledWith('roomX');
    expect(mockEmit).toHaveBeenCalledWith('event', { val: 5 });
  });

  it('should not crash if emitToRoom called without server', () => {
    const serviceNoServer = new SocketManagerService();
    expect(() => serviceNoServer.emitToRoom('roomX', 'event', {})).not.toThrow();
  });

  it('should broadcast event', () => {
    const data = [{ id: '1' }];
    service.broadcast('update', data);
    expect(mockServer.emit).toHaveBeenCalledWith('update', data);
  });

  it('should not crash if broadcast called without server', () => {
    const serviceNoServer = new SocketManagerService();
    expect(() => serviceNoServer.broadcast('event', [])).not.toThrow();
  });

  it('should notify client', () => {
    const mockEmit = jest.fn();
    const mockServerInstance: Partial<Server> = { to: jest.fn().mockReturnValue({ emit: mockEmit }) };
    service.setServer(mockServerInstance as Server);
    service.notifyClient('sock1', 'msg', 'text');
    expect(mockServerInstance.to).toHaveBeenCalledWith('sock1');
    expect(mockEmit).toHaveBeenCalledWith('msg', 'text');
  });

  it('should not crash if notifyClient called without server', () => {
    const serviceNoServer = new SocketManagerService();
    expect(() => serviceNoServer.notifyClient('id', 'ev', 'msg')).not.toThrow();
  });

  it('should broadcastExcept a client', () => {
    const mockEmit = jest.fn();
    mockServer.except = jest.fn().mockReturnValue({
      emit: mockEmit,
    }) as unknown as Server['except'];
    service.broadcastExcept('123', 'event', { test: 1 });
    expect(mockServer.except).toHaveBeenCalledWith('123');
    expect(mockEmit).toHaveBeenCalledWith('event', { test: 1 });
  });

  it('should not crash if broadcastExcept called without server', () => {
    const serviceNoServer = new SocketManagerService();
    expect(() => serviceNoServer.broadcastExcept('id', 'event', {})).not.toThrow();
  });

  it('should remove all clients from room', () => {
    service.removeAllClients('room42');
    expect(mockServer.socketsLeave).toHaveBeenCalledWith('room42');
  });

  it('should not crash if removeAllClients called without server', () => {
    const serviceNoServer = new SocketManagerService();
    expect(() => serviceNoServer.removeAllClients('r')).not.toThrow();
  });

  it('should return a socket by id', () => {
    const fakeSocket = {} as Socket;
    Object.defineProperty(mockServer, 'sockets', {
      value: { sockets: new Map([['s1', fakeSocket]]) },
    });
    service.setServer(mockServer as Server);
    const result = service.getSocketById('s1');
    expect(result).toBe(fakeSocket);
  });

  it('should return null if socket not found', () => {
    const fakeSocket = {} as Socket;
    Object.defineProperty(mockServer, 'sockets', {
      value: { sockets: new Map([['s1', fakeSocket]]) },
    });

    service.setServer(mockServer as Server);
    const result = service.getSocketById('none');
    expect(result).toBeNull();
  });

  it('should return undefined if server not set for getSocketById', () => {
    const serviceNoServer = new SocketManagerService();
    const result = serviceNoServer.getSocketById('id');
    expect(result).toBeUndefined();
  });

  it('should overwrite server when setServer called twice', () => {
    const server1 = { emit: jest.fn() } as unknown as Server;
    const server2 = { emit: jest.fn() } as unknown as Server;
    service.setServer(server1);
    service.setServer(server2);
    expect(service['server']).toBe(server2);
  });
});
