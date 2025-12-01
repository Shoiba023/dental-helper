# Dental Maps Lead Helper - Design Guidelines

## Design Approach
**Utility-First Design System** - Clean, professional productivity tool optimized for efficiency and data clarity. Drawing inspiration from Linear's typography hierarchy and Notion's organized layouts, with emphasis on form usability and table readability.

## Visual Treatment
Per user requirements:
- Light background theme
- Blue/teal accent colors for interactive elements and highlights
- Clear, professional typography suitable for business/clinical context

## Layout System

**Two-Panel Desktop Layout:**
- Left panel: Fixed width 400px, instructions and search helpers
- Right panel: Flexible width, forms and data table
- Responsive breakpoint at md (768px): Stack vertically on mobile/tablet

**Spacing Primitives:**
Core spacing units: **4, 6, 8, 12, 16** (Tailwind scale)
- Component padding: p-6 to p-8
- Section spacing: mb-8 to mb-12
- Form field gaps: gap-6
- Table cell padding: px-4 py-3
- Panel separation: border or gap-8

**Container Structure:**
- Full viewport height layout with scrollable panels
- Left panel: Sticky positioning with overflow-y-auto
- Right panel: Main scrollable area
- Max-width constraints: None (use full available space for data density)

## Typography Hierarchy

**Font Stack:**
Primary: Inter or System UI fonts via Google Fonts
```
Headings: 'Inter', -apple-system, system-ui
Body: 'Inter', sans-serif
```

**Type Scale:**
- Page title: text-2xl, font-semibold (Dental Maps Lead Helper)
- Section headers: text-lg, font-semibold (Instructions, Add Lead, Leads Table)
- Form labels: text-sm, font-medium
- Body text: text-base
- Table headers: text-sm, font-semibold, uppercase tracking-wide
- Helper text: text-sm, text-gray-600

## Component Library

**Forms:**
- Input fields: Full width within form container, rounded-lg borders, px-4 py-3 padding
- Text inputs: Single line with h-11
- Textareas: min-h-24 for address/notes fields
- Labels: mb-2 spacing, required fields marked clearly
- Field groups: gap-6 vertical spacing
- Submit button: Full width or prominent placement, px-6 py-3

**Buttons:**
- Primary CTA: Solid background (accent color), rounded-lg, px-6 py-3, font-medium
- Secondary actions: Border style or subtle background, same padding
- Icon buttons: Square aspect ratio, p-2
- No blur backgrounds needed (no image overlays in this app)

**Instructions Panel:**
- Numbered steps: Clear hierarchy with step numbers
- City input: Compact inline form with label + input + button
- "Copy search URL" button: Secondary style, full width
- Background: Subtle differentiation from main panel (light gray bg)

**Data Table:**
- Sticky header row with background
- Alternating row backgrounds for readability
- Column widths: Fixed for dates/ratings, flexible for text content
- Row hover state for interactive feedback
- Compact row height (h-12) for data density
- Border-collapse for clean grid appearance

**Filter/Search:**
- Positioned above table, mb-6
- Inline layout: Search input + filter dropdown (if needed)
- Real-time filtering with visual feedback

**Export Controls:**
- "Download CSV" button: Positioned top-right above table
- Icon + text label for clarity

**Success/Error Messages:**
- Toast-style notifications or inline alerts
- Position: Top-right corner for toasts or below form for inline
- Auto-dismiss after 4 seconds for success, manual dismiss for errors
- Rounded corners, adequate padding (px-4 py-3)

**Google Places API Section:**
- Conditional rendering when API key detected
- Compact form: Query input + Fetch button in row layout
- Results count feedback after import
- Positioned above manual form, clearly separated (border-top or background difference)

## Interaction Patterns

**Form Behavior:**
- Clear form after successful save
- Focus management: Return to first field after save
- Real-time validation on blur for required fields
- Disabled submit state until minimum requirements met

**Table Interactions:**
- Click row to view full details (future enhancement ready)
- Sortable columns on header click
- Responsive table: Horizontal scroll on mobile or card layout transformation

**Loading States:**
- Button loading spinners during API calls
- Table skeleton or loading indicator during fetch
- Disable form during submission

## Mobile Responsiveness

**Breakpoint Strategy:**
- Desktop (lg): Two-panel side-by-side
- Tablet (md): Stacked panels, full-width
- Mobile (base): Single column, compact form inputs

**Mobile Optimizations:**
- Reduce padding to p-4
- Stack form fields with gap-4
- Convert table to card layout or horizontal scroll
- Touch-friendly tap targets (min 44px height)

## Data Presentation

**Table Columns Priority:**
1. Clinic Name (primary, bold)
2. City (medium emphasis)
3. Phone (monospace font for readability)
4. Website (truncated with ellipsis, clickable)
5. Rating (star icon + number)
6. Source (badge style)
7. Created At (compact date format)

**Empty States:**
- Centered message when no leads exist
- Helpful prompt to add first lead
- Icon + text layout

## Accessibility
- Semantic HTML throughout (form, table elements)
- Label association for all inputs
- Keyboard navigation support
- ARIA labels for icon-only buttons
- Focus visible states on all interactive elements

## Images
No hero images or photography needed for this utility application. Icon usage only for:
- Section headers (map pin, list icons)
- Form field helpers (phone, email icons)
- Button actions (download, search icons)
Use Heroicons or similar icon library via CDN.