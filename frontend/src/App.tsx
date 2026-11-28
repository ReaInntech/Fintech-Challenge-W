import { Provider } from 'react-redux';
import { store } from './app/store';
import { StorefrontPage } from './components/pages';

export function App() {
  return (
    <Provider store={store}>
      <StorefrontPage />
    </Provider>
  );
}
