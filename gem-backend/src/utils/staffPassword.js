const validStaffPassword = value => typeof value === 'string' && value.length >= 8 && /\p{L}/u.test(value) && /[0-9]/.test(value);
const passwordRule = 'Password must be at least 8 characters and include a letter and a number.';

module.exports = { validStaffPassword, passwordRule };
