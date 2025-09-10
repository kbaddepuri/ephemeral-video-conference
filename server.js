const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');
const { v4: uuidv4 } = require('uuid');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

const PORT = process.env.PORT || 3000;

// Serve static frontend
app.use(express.static(path.join(__dirname, 'public')));

// Ephemeral room cleanup
const rooms = new Map();
const ROOM_TTL = 5 * 60 * 1000;

function touchRoom(roomId) {
  const now = Date.now();
  if (!rooms.has(roomId)) {
    rooms.set(roomId, { lastActive: now, timer: null });
  } else {
    rooms.get(roomId).lastActive = now;
  }
  const entry = rooms.get(roomId);
  if (entry.timer) clearTimeout(entry.timer);
  entry.timer = setTimeout(() => {
    console.log('Cleaning up room', roomId);
    rooms.delete(roomId);
  }, ROOM_TTL);
}

io.on('connection', (socket) => {
  console.log('socket connected', socket.id);

  socket.on('create-room', (cb) => {
    const roomId = uuidv4();
    touchRoom(roomId);
    cb({ roomId });
  });

  socket.on('join-room', ({ roomId }, cb) => {
    touchRoom(roomId);
    socket.join(roomId);
    console.log(`socket ${socket.id} joined room ${roomId}`);
    const clients = Array.from(io.sockets.adapter.rooms.get(roomId) || []).filter(id => id !== socket.id);
    cb({ peers: clients });
    socket.to(roomId).emit('peer-joined', { id: socket.id });
  });

  socket.on('offer', ({ to, offer }) => {
    io.to(to).emit('offer', { from: socket.id, offer });
  });

  socket.on('answer', ({ to, answer }) => {
    io.to(to).emit('answer', { from: socket.id, answer });
  });

  socket.on('ice-candidate', ({ to, candidate }) => {
    io.to(to).emit('ice-candidate', { from: socket.id, candidate });
  });

  socket.on('chat', ({ roomId, message }) => {
    touchRoom(roomId);
    io.to(roomId).emit('chat', { from: socket.id, message });
  });

  socket.on('disconnecting', () => {
    for (const roomId of socket.rooms) {
      if (roomId === socket.id) continue;
      socket.to(roomId).emit('peer-left', { id: socket.id });
    }
  });

  socket.on('disconnect', () => {
    console.log('socket disconnected', socket.id);
  });
});

app.get('/new', (req, res) => {
  const rid = uuidv4();
  res.redirect(`/index.html?room=${rid}`);
});

server.listen(PORT, () => {
  console.log(`Server listening on http://localhost:${PORT}`);
});
