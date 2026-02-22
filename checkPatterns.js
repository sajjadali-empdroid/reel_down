const axios = require('axios');
(async () => {
  try {
    const res = await axios.get('https://www.instagram.com/p/CxGxLxMoy6V/', { timeout: 15000 });
    const html = res.data;
    console.log('html length', html.length);
    console.log('has NEXT_DATA?', /__NEXT_DATA__/.test(html));
    console.log('has window._sharedData?', /window\._sharedData/.test(html));
    console.log('has video_url regex?', /"video_url"/.test(html));
    console.log('video_url matches:', html.match(/"video_url":"([^\"]+)"/));
    console.log('has contentUrl', /"contentUrl"/.test(html));
    console.log('contentUrl matches:', html.match(/"contentUrl":"([^\"]+)"/));
    console.log('has playable_url', /"playable_url"/.test(html));
    console.log('playable matches', html.match(/"playable_url":"([^\"]+)"/));
    const nextIndex = html.indexOf('__NEXT_DATA__');
    console.log('nextIndex', nextIndex);
    if(nextIndex !== -1) console.log('snippet', html.substr(nextIndex,300));
  } catch(e){
    console.error('error', e.message);
  }
})();