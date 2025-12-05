import axios from 'axios';
import fs from 'fs';
import path from 'path';

const OVERPASS_URL = 'https://overpass-api.de/api/interpreter';
const BENGALURU_BBOX = '12.8,77.5,13.1,77.8'; // South, West, North, East

const query = `
  [out:json][timeout:25];
  (
    way["highway"](12.8,77.5,13.1,77.8);
  );
  out body;
  >;
  out skel qt;
`;

interface OSMNode {
    id: number;
    lat: number;
    lon: number;
}

interface OSMWay {
    id: number;
    nodes: number[];
    tags: { [key: string]: string };
}

interface GraphNode {
    id: string;
    lat: number;
    lon: number;
    neighbors: { nodeId: string; weight: number }[];
}

const fetchGraph = async () => {
    try {
        console.log('Fetching data from Overpass API...');
        const response = await axios.post(OVERPASS_URL, `data=${encodeURIComponent(query)}`, {
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        });

        const data = response.data;
        const nodes: Map<number, OSMNode> = new Map();
        const ways: OSMWay[] = [];

        data.elements.forEach((el: any) => {
            if (el.type === 'node') {
                nodes.set(el.id, { id: el.id, lat: el.lat, lon: el.lon });
            } else if (el.type === 'way') {
                ways.push({ id: el.id, nodes: el.nodes, tags: el.tags });
            }
        });

        console.log(`Fetched ${nodes.size} nodes and ${ways.length} ways.`);

        const graph: { [key: string]: GraphNode } = {};

        // Initialize graph nodes
        nodes.forEach((node) => {
            graph[node.id] = {
                id: node.id.toString(),
                lat: node.lat,
                lon: node.lon,
                neighbors: [],
            };
        });

        // Build edges
        ways.forEach((way) => {
            for (let i = 0; i < way.nodes.length - 1; i++) {
                const u = way.nodes[i];
                const v = way.nodes[i + 1];

                if (graph[u] && graph[v]) {
                    const dist = getDistance(graph[u], graph[v]);
                    graph[u].neighbors.push({ nodeId: v.toString(), weight: dist });
                    graph[v].neighbors.push({ nodeId: u.toString(), weight: dist }); // Undirected for now
                }
            }
        });

        // Prune isolated nodes
        let connectedNodes = 0;
        for (const id in graph) {
            if (graph[id].neighbors.length === 0) {
                delete graph[id];
            } else {
                connectedNodes++;
            }
        }

        console.log(`Graph built with ${connectedNodes} connected nodes.`);

        const outputPath = path.join(__dirname, '../../../data/bengaluru_graph.json');
        fs.writeFileSync(outputPath, JSON.stringify(graph, null, 2));
        console.log(`Graph saved to ${outputPath}`);

    } catch (error) {
        console.error('Error fetching graph:', error);
    }
};

function getDistance(node1: GraphNode, node2: GraphNode): number {
    const R = 6371e3; // metres
    const φ1 = (node1.lat * Math.PI) / 180;
    const φ2 = (node2.lat * Math.PI) / 180;
    const Δφ = ((node2.lat - node1.lat) * Math.PI) / 180;
    const Δλ = ((node2.lon - node1.lon) * Math.PI) / 180;

    const a =
        Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
        Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) * Math.sin(Δλ / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

    return R * c;
}

fetchGraph();
