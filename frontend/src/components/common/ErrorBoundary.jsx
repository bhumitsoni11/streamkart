import React from 'react';
import { HiRefresh, HiExclamationCircle } from 'react-icons/hi';
import Button from '../ui/Button';

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error('Uncaught error in ErrorBoundary:', error, errorInfo);
    
    // Check if error is due to stale dynamic import chunk (new deployment)
    const isChunkError =
      error?.name === 'TypeError' ||
      error?.message?.includes('Failed to fetch dynamically imported module') ||
      error?.message?.includes('Importing a module script failed');

    if (isChunkError) {
      const key = 'streamkart_chunk_reload_eb';
      if (!sessionStorage.getItem(key)) {
        sessionStorage.setItem(key, 'true');
        window.location.reload();
      }
    }
  }

  handleReload = () => {
    sessionStorage.clear();
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      const isChunkError =
        this.state.error?.message?.includes('Failed to fetch dynamically imported module') ||
        this.state.error?.message?.includes('Importing a module script failed');

      return (
        <div className="min-h-screen flex items-center justify-center bg-[#0F0F12] p-4">
          <div className="bg-[#16161A] rounded-[16px] border border-white/[0.08] p-8 max-w-md w-full text-center">
            <div className="w-12 h-12 bg-[#0F0F12] border border-white/[0.08] rounded-[10px] flex items-center justify-center mx-auto mb-5 text-[#4ADE80]">
              <HiExclamationCircle className="w-6 h-6" />
            </div>
            <h2 className="text-xl font-semibold text-[#F4F4F5] mb-2 tracking-tight">
              {isChunkError ? 'App update ready' : 'Unable to display this view'}
            </h2>
            <p className="text-[#A1A1AA] text-sm mb-6 leading-relaxed">
              {isChunkError
                ? 'A newer frontend build is live. Reload the page to fetch the updated scripts.'
                : 'A rendering failure interrupted this screen. Reload the page or check your network connection.'}
            </p>
            <Button
              onClick={this.handleReload}
              className="w-full"
              size="lg"
            >
              <HiRefresh className="w-4 h-4" />
              Reload StreamKart
            </Button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
