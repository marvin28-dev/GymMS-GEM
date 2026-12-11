const isFullAccess = (type) => /^(full access|acces complet)$/.test(String(type || '').normalize('NFD').replace(/\p{M}/gu, '').trim().replace(/\s+/g, ' ').toLowerCase());

module.exports = { isFullAccess };
