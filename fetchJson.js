const axios = require('axios');
(async () => {
  try {
    const url = 'https://www.instagram.com/p/CxGxLxMoy6V/?__a=1&__d=dis';
    const res = await axios.get(url, { timeout: 15000 });
    console.log('status', res.status);
    console.log('type', res.headers['content-type']);
    console.log('data starts', res.data.substring(0,500));
  } catch (e) {
    console.error('error', e.message);
    if (e.response) {
      console.error('status', e.response.status);
      console.error('data snippet', e.response.data && e.response.data.toString().substring(0,500));
    }
  }
})();