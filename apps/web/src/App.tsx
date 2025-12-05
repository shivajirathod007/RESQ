import { useEffect } from 'react';
import { MapComponent } from './components/Map';
import { Sidebar } from './components/Sidebar';
import { Auth } from './components/Auth';
import { useAppStore } from './store';
import axios from 'axios';

function App() {
  const { setHazards, showAuthModal, setShowAuthModal } = useAppStore();

  useEffect(() => {
    // Fetch initial data
    const fetchData = async () => {
      try {
        const response = await axios.get('http://localhost:3000/api/hazards');
        setHazards(response.data);
      } catch (error) {
        console.error('Error fetching hazards:', error);
      }
    };
    fetchData();
  }, [setHazards]);

  return (
    <div className="w-full h-screen relative">
      <Sidebar />
      <MapComponent />
      {showAuthModal && <Auth onClose={() => setShowAuthModal(false)} />}
    </div>
  );
}

export default App;
