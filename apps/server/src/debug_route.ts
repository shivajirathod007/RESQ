import { RoutingService } from './services/RoutingService';

const service = new RoutingService();

// Allow graph to load
setTimeout(() => {
    const startLat = 12.9716;
    const startLon = 77.5946;
    const endLat = 12.9352;
    const endLon = 77.6245;

    console.log(`Testing Route: (${startLat}, ${startLon}) -> (${endLat}, ${endLon})`);

    // Access private graph via any cast to debug
    const graph = (service as any).graph;

    const findNearestValidNode = (lat: number, lon: number) => {
        let nearestNode = null;
        let minDist = Infinity;

        for (const id in graph) {
            const node = graph[id];
            // Check if node has neighbors
            if (!node.neighbors || node.neighbors.length === 0) continue;

            const dist = Math.sqrt(Math.pow(node.lat - lat, 2) + Math.pow(node.lon - lon, 2));
            if (dist < minDist) {
                minDist = dist;
                nearestNode = id;
            }
        }
        return nearestNode;
    };

    const startNodeId = findNearestValidNode(startLat, startLon);
    const endNodeId = findNearestValidNode(endLat, endLon);

    console.log(`New Start Node: ${startNodeId}`);
    console.log(`New End Node: ${endNodeId}`);

    if (startNodeId && endNodeId) {
        const startNode = graph[startNodeId];
        const endNode = graph[endNodeId];

        console.log(`Selected Start Node: ${startNodeId}`);
        console.log(`Neighbors: ${JSON.stringify(startNode.neighbors)}`);

        // Check if neighbors exist in graph
        startNode.neighbors.forEach((n: any) => {
            console.log(`Neighbor ${n.nodeId} exists? ${!!graph[n.nodeId]}`);
        });

        console.log(`Testing Route with valid nodes: (${startNode.lat}, ${startNode.lon}) -> (${endNode.lat}, ${endNode.lon})`);

        const result = service.findPath(startNode.lat, startNode.lon, endNode.lat, endNode.lon);

        if (result) {
            console.log('Path found!');
            console.log('Distance:', result.distance);
        } else {
            console.error('No path found even with valid nodes.');
        }
    } else {
        console.error('Could not find valid start/end nodes.');
    }
}, 1000);
