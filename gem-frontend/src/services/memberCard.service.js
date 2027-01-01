import axios from 'axios';
import { withProgress } from './requestProgress';
import api from './api';

// The public portal must never send a staff session or invoke its sign-out handler.
export const postCard = (path, data) => withProgress(axios.post(api.defaults.baseURL + '/members/card/' + path, data));
