// Copyright 2026 Boda
//
// Licensed under the MIT License.

import { WebSocketServer, WebSocket } from 'ws';
import type { AddressInfo } from 'net';

export class MockHarnessServer {
  private wss: WebSocketServer | null = null;
  private activeSockets = new Set<WebSocket>();
  private messageHandlers: ((msg: any, ws: WebSocket) => void)[] = [];
  private connectionHandlers: ((ws: WebSocket) => void)[] = [];

  constructor() {}

  /**
   * Starts the mock server on an ephemeral port.
   */
  start(): Promise<string> {
    return new Promise((resolve, reject) => {
      try {
        this.wss = new WebSocketServer({ port: 0 });

        this.wss.on('listening', () => {
          if (!this.wss) return reject(new Error('WebSocketServer is null'));
          const addr = this.wss.address() as AddressInfo;
          resolve(`ws://localhost:${addr.port}`);
        });

        this.wss.on('connection', (ws) => {
          this.activeSockets.add(ws);

          ws.on('message', (data) => {
            try {
              const msg = JSON.parse(data.toString());
              for (const handler of this.messageHandlers) {
                handler(msg, ws);
              }
            } catch (err) {
              console.error('MockServer: Error parsing client message:', err);
            }
          });

          ws.on('close', () => {
            this.activeSockets.delete(ws);
          });

          ws.on('error', (err) => {
            console.error('MockServer: Socket error:', err);
            this.activeSockets.delete(ws);
          });

          for (const handler of this.connectionHandlers) {
            handler(ws);
          }
        });

        this.wss.on('error', (err) => {
          reject(err);
        });
      } catch (err) {
        reject(err);
      }
    });
  }

  /**
   * Registers a connection handler.
   */
  onConnection(handler: (ws: WebSocket) => void): void {
    this.connectionHandlers.push(handler);
  }

  /**
   * Registers a message handler.
   */
  onMessage(handler: (msg: any, ws: WebSocket) => void): void {
    this.messageHandlers.push(handler);
  }

  /**
   * Broadcasts a JSON message to all active client connections.
   */
  broadcast(msg: any): void {
    const payload = JSON.stringify(msg);
    for (const ws of this.activeSockets) {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(payload);
      }
    }
  }

  /**
   * Sends a JSON message to a specific connection.
   */
  sendTo(ws: WebSocket, msg: any): void {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
    }
  }

  /**
   * Stops the server, closes all active connections, and cleans up completely.
   */
  async stop(): Promise<void> {
    const closePromises: Promise<void>[] = [];
    for (const ws of this.activeSockets) {
      if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
        closePromises.push(
          new Promise<void>((resolve) => {
            ws.once('close', () => resolve());
            ws.close();
          }),
        );
      }
    }

    this.activeSockets.clear();
    this.messageHandlers = [];
    this.connectionHandlers = [];

    if (this.wss) {
      const server = this.wss;
      this.wss = null;
      await new Promise<void>((resolve, reject) => {
        server.close((err) => {
          if (err) reject(err);
          else resolve();
        });
      });
    }

    await Promise.all(closePromises);
  }
}
