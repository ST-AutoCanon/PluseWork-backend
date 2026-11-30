const isMailMenuItem = (item) =>
  item?.path === "/mail" || item?.path === "/Mail";

const withoutMailMenuItems = (items) =>
  (Array.isArray(items) ? items : []).filter((item) => !isMailMenuItem(item));

function withAuthorizedMailMenuItem(items, mailItem) {
  const menu = withoutMailMenuItems(items);
  if (!mailItem || !isMailMenuItem(mailItem)) return menu;
  return [...menu, { ...mailItem, path: "/mail" }];
}

module.exports = {
  isMailMenuItem,
  withoutMailMenuItems,
  withAuthorizedMailMenuItem,
};
