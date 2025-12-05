import { RoutingService } from './services/RoutingService';

const service = new RoutingService();

// Allow graph to load
setTimeout(() => {
    const startLat = 12.9716;
    const startLon = 77.5946;
    const endLat = 12.9352;
    const endLon = 77.6245;

    console.log(`Verifying Route: (${startLat}, ${startLon}) -> (${endLat}, ${endLon})`);

    const result = service.findPath(startLat, startLon, endLat, endLon);

    if (result) {
        console.log('SUCCESS: Path found!');
        console.log('Distance:', result.distance);
        console.log('Reliability:', result.reliability);
        console.log('Path nodes:', result.path.length);
    } else {
        console.error('FAILURE: No path found.');
    }
}, 1000);
