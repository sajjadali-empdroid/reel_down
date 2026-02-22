const axios = require('axios');
(async () => {
  try {
    const res = await axios.get('https://www.instagram.com/p/CxGxLxMoy6V/');
    console.log('status', res.status);
    console.log(res.data.substring(0,1000));
  } catch(e){
    console.error('fetch error', e.message);
  }
})();