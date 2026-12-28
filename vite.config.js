import { defineConfig } from 'vite';
import { attachRooms } from './server/rooms.js';

// khi chạy thử trên máy, phòng chơi online nằm chung với máy chủ của Vite
export default defineConfig({
  plugins: [{ name: 'phong-choi', configureServer(server) { if (server.httpServer) attachRooms(server.httpServer); } }],
});
