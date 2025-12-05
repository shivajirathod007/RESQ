import axios from 'axios';

const testOSRM = async () => {
    const startLat = 18.458073;
    const startLon = 73.873538;
    const endLat = 18.461045;
    const endLon = 73.877701;

    const servers = [
        'https://routing.openstreetmap.de/routed-car/route/v1/driving',
        'http://router.project-osrm.org/route/v1/driving',
        'https://router.project-osrm.org/route/v1/driving'
    ];

    for (const baseUrl of servers) {
        const url = `${baseUrl}/${startLon},${startLat};${endLon},${endLat}?overview=full&geometries=geojson`;
        console.log(`Testing URL: ${url}`);

        try {
            const start = Date.now();
            const response = await axios.get(url, { timeout: 30000 }); // 30s timeout
            const duration = Date.now() - start;
            console.log(`Success! Took ${duration}ms`);
            console.log('Route found:', response.data.routes.length > 0);
            return; // Exit on success
        } catch (error: any) {
            console.error('Error:', error.message);
            if (error.code === 'ECONNABORTED') {
                console.error('Request timed out');
            }
        }
    }
    console.log('All servers failed.');
};

testOSRM();
