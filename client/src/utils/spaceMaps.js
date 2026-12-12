export const MAP_SLUGS = {
  classroom: "classroom",
  office: "office",
  event: "event_hall",
  forest: "forest",
};

export const spacePath = (id, template) =>
  `/space/${id}/${MAP_SLUGS[template] || MAP_SLUGS.classroom}`;