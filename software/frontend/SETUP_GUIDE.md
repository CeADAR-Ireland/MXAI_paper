# Quick Setup Guide - XAI Management Dashboard

## Installation Steps

1. **Navigate to the project directory:**

   ```bash
   cd xai-management-app
   ```

2. **Install dependencies:**

   ```bash
   npm install
   ```

3. **Start the development server:**

   ```bash
   npm run dev
   ```

4. **Open your browser:**
   The app will automatically open at `http://localhost:3000`

## What You'll See

### Sidebar Navigation

- **Explanations** (default view)
- **Intents**

### Explanations Screen Features

- Search bar for filtering
- Table with columns: ID, Description, Time, Data Type, Status, Actions
- Status badges: Processing (yellow), Explained (green), Canceled (gray), Failed (red)
- Action buttons that adapt based on status:
  - **View**: Always available
  - **Generate**: For Failed/Canceled items
  - **Cancel**: For Processing items
  - **Delete**: Always available
- "New Explanation" button (top right)
- Pagination at the bottom

### Intents Screen Features

- Search bar for filtering
- Table with columns: ID, Description, Time, Data Type, Actions
- Action buttons:
  - **Generate**: Creates a new explanation
  - **View**: Shows intent details
  - **Delete**: Removes the intent
- Pagination at the bottom

## Testing the UI

1. **Search Functionality:**
   - Type in the search box to filter results in real-time
   - Try searching by ID, description, model, or status

2. **View Details:**
   - Click the eye icon to view full details in a modal
   - See all fields including dataset ID, model ID, methods, etc.

3. **Action Buttons:**
   - Hover over action buttons to see tooltips
   - Click delete to see confirmation dialogs
   - Notice how available actions change based on status (explanations)

4. **Pagination:**
   - Use pagination controls at the bottom to navigate through pages
   - Currently showing 10 items per page

## Mock Data

The application uses mock data from:

- `src/data/mockExplanations.js` - 8 sample explanations

## Design Highlights

✨ **Modern & Professional**

- Clean Material-UI components
- Smooth hover transitions
- Color-coded status indicators
- Professional spacing and typography

🎨 **Color Scheme**

- Primary: Blue (#3b82f6)
- Secondary: Green (#10b981)
- Warning: Orange (#f59e0b)
- Error: Red (#ef4444)
- Dark sidebar: Slate (#1e293b)

📱 **Responsive**

- Desktop optimized
- Tablet friendly
- Clean, organized layout

## Next Steps for Production

1. **Connect to Real APIs:**
   - Replace mock data with API calls
   - Implement endpoints in `src/services/api.js`
   - Add error handling and loading states

2. **Add Authentication:**
   - Implement user login
   - Add JWT token handling
   - Secure routes

3. **Enhance Features:**
   - File upload for new explanations
   - Real-time status updates
   - Export functionality
   - Advanced filtering

4. **Testing:**
   - Add unit tests
   - Integration tests
   - E2E tests

## Troubleshooting

**Port already in use?**

- Change the port in `vite.config.js`

**Dependencies not installing?**

- Try `npm cache clean --force` then `npm install` again

**Styles not loading?**

- Make sure PostCSS and Tailwind are properly configured
- Check that `index.css` is imported in `main.jsx`

## Tech Stack

- React 18.2
- Material-UI 5.15
- Tailwind CSS 3.4
- Vite 5.0

Enjoy building with the XAI Management Dashboard! 🚀
