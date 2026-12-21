const mongoose = require('mongoose');
const Space = require('./models/Space');

const MAX_PLAYERS = 10;

function createPresence(io, rooms, maxPlayers = MAX_PLAYERS) {
  const keyOf = new Map();
  const peopleIn = (rid) => {
    const seen = new Map();
    for (const p of Object.values(rooms[rid] || {})) {
      const k = keyOf.get(p.id) || p.id;
      if (!seen.has(k)) seen.set(k, { id: p.id, name: p.name, avatarIndex: p.avatarIndex });
    }
    return [...seen.values()];
  };

  const allowed = async (socket, ids) => {
    const key = socket.data.userKey;
    const valid = ids.filter((id) => mongoose.isValidObjectId(id));
    if (!key || !valid.length) return [];
    const rows = await Space.find({
      _id: { $in: valid },
      $or: [{ ownerEmail: key }, { 'members.emailId': key }],
    }).select('_id').lean();
    return rows.map((r) => String(r._id));
  };

  function changed(rid) {
    rid = String(rid);
    const players = peopleIn(rid);
    io.to('roster:' + rid).emit('roster', { players, max: maxPlayers });
    io.to('presence:' + rid).emit('presence-update', { spaceId: rid, count: players.length });
  }

  function isFull(rid, socketId) {
    const room = rooms[rid] || {};
    return !room[socketId] && Object.keys(room).length >= maxPlayers;
  }

  function register(socket) {
    if (socket.data.userKey) keyOf.set(socket.id, socket.data.userKey);
    socket.on('disconnect', () => keyOf.delete(socket.id));

    socket.on('roster-subscribe', async ({ roomId } = {}) => {
      try {
        const rid = String(roomId || '');
        if (!(await allowed(socket, [rid])).length) return;
        socket.join('roster:' + rid);
        socket.emit('roster', { players: peopleIn(rid), max: maxPlayers });
      } catch (err) {
        console.log('roster-subscribe error:', err.message);
      }
    });

    socket.on('presence-subscribe', async ({ spaceIds } = {}) => {
      try {
        const ids = (Array.isArray(spaceIds) ? spaceIds : []).map(String).slice(0, 50);
        const ok = await allowed(socket, ids);

        for (const old of socket.data.presenceIds || []) socket.leave('presence:' + old);
        socket.data.presenceIds = ok;

        const counts = {};
        for (const id of ok) {
          socket.join('presence:' + id);
          counts[id] = peopleIn(id).length;
        }
        socket.emit('presence-counts', { counts });
      } catch (err) {
        console.log('presence-subscribe error:', err.message);
      }
    });
  }

  return { register, changed, isFull, MAX_PLAYERS: maxPlayers };
}

module.exports = { createPresence, MAX_PLAYERS };