# Frontend - Zendesk to SharePoint Migration UI

React-based frontend application that provides an intuitive interface for selecting and migrating Zendesk articles to SharePoint.

## Features

- 🌳 **Hierarchical Article Tree**: Interactive tree view of Zendesk knowledge base structure
- ✅ **Smart Selection**: Cascading selection with parent-child relationships
- 📊 **Real-time Progress**: Live migration progress with WebSocket updates
- 🎨 **Modern UI**: Clean, responsive design with accessibility support
- 🔄 **Error Recovery**: Comprehensive error handling with retry capabilities

## Architecture

The frontend is built with modern React patterns:

- **React 18**: Latest React features with concurrent rendering
- **TypeScript**: Full type safety throughout the application
- **React Query**: Efficient data fetching and caching
- **React Router**: Client-side routing for navigation
- **Vite**: Fast development server and optimized builds

## Components

### Core Components

#### Hierarchical Tree Component
Displays Zendesk articles in a tree structure with selection capabilities:

```typescript
interface TreeProps {
  articles: ArticleNode[];
  selectedIds: Set<string>;
  onSelectionChange: (id: string, selected: boolean) => void;
  expandedNodes: Set<string>;
  onNodeToggle: (id: string) => void;
  loading?: boolean;
}
```

#### Selection Manager
Handles complex selection logic with cascading behavior:

```typescript
interface UseSelectionReturn {
  selectedIds: Set<string>;
  partiallySelectedIds: Set<string>;
  selectArticle: (id: string) => void;
  deselectArticle: (id: string) => void;
  toggleArticle: (id: string) => void;
  selectAll: () => void;
  deselectAll: () => void;
  totalSelected: number;
}
```

#### Progress Display
Real-time migration progress visualization:

```typescript
interface ProgressDisplayProps {
  progress: MigrationProgress;
  onRetry?: (articleIds: string[]) => void;
  onCancel?: () => void;
}
```

### Custom Hooks

#### useSelection
Manages article selection state with cascading logic:

```typescript
const { selectedIds, selectArticle, deselectArticle, totalSelected } = useSelection(hierarchy);
```

#### useTreeExpansion
Handles tree node expansion and collapse:

```typescript
const { expandedNodes, expandNode, collapseNode, expandAll } = useTreeExpansion();
```

#### useMigration
Manages migration process and real-time updates:

```typescript
const { startMigration, progress, isActive, retryFailedArticles } = useMigration();
```

## Development

### Setup

```bash
cd packages/frontend
npm install
cp .env.example .env
# Edit .env with your configuration
npm run dev
```

### Available Scripts

```bash
# Development
npm run dev          # Start Vite dev server
npm run build        # Build for production
npm run preview      # Preview production build

# Testing
npm run test         # Run Jest tests
npm run test:watch   # Run tests in watch mode
npm run test:coverage # Run tests with coverage

# Code Quality
npm run lint         # Run ESLint
npm run lint:fix     # Fix ESLint issues
```

### Project Structure

```
src/
├── components/          # Reusable UI components
│   ├── ui/             # Basic UI components (buttons, inputs, etc.)
│   ├── tree/           # Tree-related components
│   ├── progress/       # Progress tracking components
│   └── ErrorBoundary.tsx
├── pages/              # Page components
│   └── MigrationPage.tsx
├── hooks/              # Custom React hooks
│   ├── useSelection.ts
│   ├── useTreeExpansion.ts
│   └── useMigration.ts
├── services/           # API client and utilities
│   ├── api.ts
│   └── websocket.ts
├── types/              # TypeScript type definitions
│   └── index.ts
├── test/               # Test utilities and setup
│   └── setup.ts
├── App.tsx             # Main App component
├── main.tsx            # Application entry point
├── index.css           # Global styles
└── App.css             # App-specific styles
```

## Styling

The application uses a custom CSS design system with:

- **CSS Custom Properties**: Consistent theming and colors
- **Utility Classes**: Common styling patterns
- **Component-Scoped Styles**: Modular CSS organization
- **Responsive Design**: Mobile-first approach
- **Accessibility**: WCAG 2.1 compliance

### Design Tokens

```css
:root {
  /* Colors */
  --color-primary: #3b82f6;
  --color-success: #10b981;
  --color-warning: #f59e0b;
  --color-error: #ef4444;
  
  /* Spacing */
  --spacing-sm: 0.5rem;
  --spacing-md: 1rem;
  --spacing-lg: 1.5rem;
  
  /* Shadows */
  --shadow-sm: 0 1px 2px 0 rgb(0 0 0 / 0.05);
  --shadow-md: 0 4px 6px -1px rgb(0 0 0 / 0.1);
}
```

## State Management

### React Query
Used for server state management:

```typescript
// Fetch articles
const { data: articles, isLoading, error } = useQuery({
  queryKey: ['articles'],
  queryFn: fetchArticles,
  staleTime: 5 * 60 * 1000, // 5 minutes
});

// Start migration
const migrationMutation = useMutation({
  mutationFn: startMigration,
  onSuccess: (data) => {
    // Handle success
  },
  onError: (error) => {
    // Handle error
  },
});
```

### Local State
Component state managed with React hooks:

```typescript
// Selection state
const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

// UI state
const [expandedNodes, setExpandedNodes] = useState<Set<string>>(new Set());
const [loading, setLoading] = useState(false);
```

## Real-time Updates

WebSocket integration for live migration progress:

```typescript
const useWebSocket = (url: string) => {
  const [socket, setSocket] = useState<WebSocket | null>(null);
  const [lastMessage, setLastMessage] = useState<WebSocketMessage | null>(null);

  useEffect(() => {
    const ws = new WebSocket(url);
    
    ws.onmessage = (event) => {
      const message = JSON.parse(event.data);
      setLastMessage(message);
    };

    setSocket(ws);
    return () => ws.close();
  }, [url]);

  return { socket, lastMessage };
};
```

## Testing

### Unit Tests
Component testing with React Testing Library:

```typescript
import { render, screen, fireEvent } from '@testing-library/react';
import { TreeComponent } from './TreeComponent';

test('should select article when checkbox is clicked', () => {
  const mockOnSelectionChange = jest.fn();
  render(
    <TreeComponent
      articles={mockArticles}
      selectedIds={new Set()}
      onSelectionChange={mockOnSelectionChange}
    />
  );

  fireEvent.click(screen.getByRole('checkbox'));
  expect(mockOnSelectionChange).toHaveBeenCalledWith('article-1', true);
});
```

### Property-Based Tests
Using fast-check for comprehensive testing:

```typescript
import * as fc from 'fast-check';

test('selection cascade should maintain consistency', () => {
  fc.assert(
    fc.property(
      fc.array(fc.record({ id: fc.string(), children: fc.array(fc.string()) })),
      (hierarchy) => {
        // Test that parent selection always selects all children
        const result = applySelection(hierarchy, 'parent-id', true);
        expect(allChildrenSelected(result, 'parent-id')).toBe(true);
      }
    )
  );
});
```

## Performance

### Optimization Strategies

1. **Virtual Scrolling**: For large article hierarchies
2. **Memoization**: React.memo for expensive components
3. **Code Splitting**: Lazy loading of route components
4. **Bundle Optimization**: Tree shaking and chunk splitting

### Bundle Analysis

```bash
npm run build
npx vite-bundle-analyzer dist
```

## Accessibility

- **Keyboard Navigation**: Full keyboard support for all interactions
- **Screen Reader Support**: Proper ARIA labels and roles
- **Focus Management**: Logical focus order and visible focus indicators
- **Color Contrast**: WCAG AA compliant color combinations
- **Semantic HTML**: Proper use of semantic elements

## Browser Support

- Chrome 90+
- Firefox 88+
- Safari 14+
- Edge 90+

## Deployment

### Production Build

```bash
npm run build
```

Generates optimized static files in the `dist` directory.

### Environment Variables

```bash
# API Configuration
VITE_API_BASE_URL=https://api.yourdomain.com
VITE_WS_URL=wss://api.yourdomain.com

# Feature Flags
VITE_ENABLE_DEBUG_MODE=false
VITE_ENABLE_MOCK_DATA=false
```

### Static Hosting

The built application can be deployed to any static hosting service:

- Vercel
- Netlify
- AWS S3 + CloudFront
- Azure Static Web Apps
- GitHub Pages

## Troubleshooting

### Common Issues

1. **API Connection Errors**
   - Check `VITE_API_BASE_URL` configuration
   - Verify CORS settings on backend
   - Check network connectivity

2. **WebSocket Connection Issues**
   - Verify `VITE_WS_URL` configuration
   - Check firewall settings
   - Monitor browser console for errors

3. **Performance Issues**
   - Enable React DevTools Profiler
   - Check for unnecessary re-renders
   - Monitor bundle size and loading times

### Debug Mode

Enable debug mode for additional logging:

```bash
VITE_ENABLE_DEBUG_MODE=true
```

This will show detailed information about:
- API requests and responses
- State changes and updates
- WebSocket message handling
- Component render cycles