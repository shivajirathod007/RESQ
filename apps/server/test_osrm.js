const axios = require('axios');

const servers = [
    'https://osrm-proxy.fly.dev/v1/driving',
    'http://router.project-osrm.org/route/v1/driving',
    'https://router.project-osrm.org/route/v1/driving',
    'https://routing.openstreetmap.de/routed-car/route/v1/driving'
];

const startLat = 18.457997;
const startLon = 73.873444;
const endLat = 18.461030;
const endLon = 73.872714;

async function testServer(baseUrl) {
    const url = `${baseUrl}/${startLon},${startLat};${endLon},${endLat}?overview=full&geometries=geojson`;
    console.log(`Testing: ${baseUrl}`);
    try {
        const start = Date.now();
        const response = await axios.get(url, {
            timeout: 10000,
            headers: { 'User-Agent': 'ResQ-Project/1.0' }
        });
        const duration = Date.now() - start;
        console.log(`SUCCESS: ${baseUrl} (${duration}ms)`);
        console.log(`Route found: ${response.data.routes.length > 0}`);
    } catch (error) {
        console.error(`FAILED: ${baseUrl}`);
        console.error(`Error Message: ${error.message}`);
        if (error.response) {
            console.error(`Status: ${error.response.status}`);
            console.error(`Status Text: ${error.response.statusText}`);
            console.error(`Headers: ${JSON.stringify(error.response.headers)}`);
            console.error(`Data: ${JSON.stringify(error.response.data)}`);
        } else if (error.request) {
            console.error('No response received (Timeout or Network Error)');
        }
    }
}

async function run() {
    console.log('Starting OSRM connectivity test...');
    await Promise.all(servers.map(testServer));
}

run();
