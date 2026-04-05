const jwt = require('jsonwebtoken');
const User = require('./models/User');

const setupSocket = (io) => {
  // Auth middleware for Socket.IO
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (!token) {
        return next(new Error('Authentication required'));
      }

      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const user = await User.findById(decoded.id);
      if (!user || user.status === 'suspended') {
        return next(new Error('Invalid or suspended user'));
      }

      socket.user = user;
      next();
    } catch (err) {
      next(new Error('Authentication failed'));
    }
  });

  io.on('connection', (socket) => {
    console.log(`🔌 Socket connected: ${socket.user.name} (${socket.user.role})`);

    // Join a room based on user ID for targeted events
    socket.join(`user:${socket.user._id}`);

    // Join role-based rooms
    socket.join(`role:${socket.user.role}`);

    socket.on('disconnect', () => {
      console.log(`🔌 Socket disconnected: ${socket.user.name}`);
    });
  });

  return io;
};

module.exports = setupSocket;
