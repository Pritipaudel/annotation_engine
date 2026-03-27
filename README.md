# Annotation Engine

A full-stack web application for image annotation and management, built with Django REST Framework and React.

## 🚀 Features

- **Image Annotation**: Advanced annotation tools with Konva-based canvas
- **Media Management**: Upload, organize, and manage image collections
- **RESTful API**: Django REST Framework backend with MongoDB integration
- **Modern UI**: React frontend with Material-UI, Ant Design, and Radix UI components
- **Authentication**: JWT-based user authentication
- **Responsive Design**: Mobile-friendly interface with Tailwind CSS

## 🛠️ Tech Stack

### Backend
- **Django** 4.2+ - Python web framework
- **Django REST Framework** - API toolkit
- **MongoDB** - NoSQL database (via MongoEngine)
- **JWT** - Token-based authentication
- **Pillow** - Image processing

### Frontend
- **React** 18.3 - UI library
- **TypeScript** - Type-safe JavaScript
- **Vite** - Build tool and dev server
- **Tailwind CSS** - Utility-first CSS framework
- **Material-UI & Ant Design** - Component libraries
- **Konva/React-Konva** - Canvas drawing library
- **Axios** - HTTP client
- **React Router** - Client-side routing

## 📋 Prerequisites

- Python 3.8+
- Node.js 16+
- MongoDB 4.4+
- npm or pnpm

## 🔧 Installation

### Backend Setup

1. Navigate to the backend directory:
```bash
cd backend
```

2. Create a virtual environment:
```bash
python -m venv venv
```

3. Activate the virtual environment:
   - Windows: `venv\Scripts\activate`
   - Linux/Mac: `source venv/bin/activate`

4. Install dependencies:
```bash
pip install -r requirements.txt
```

5. Copy the example environment file and configure:
```bash
copy .env.example .env
```

6. Run migrations:
```bash
python manage.py migrate
```

7. Start the development server:
```bash
python manage.py runserver
```

The backend will be available at `http://localhost:8000`

### Frontend Setup

1. Navigate to the frontend directory:
```bash
cd frontend
```

2. Install dependencies:
```bash
npm install
# or
pnpm install
```

3. Start the development server:
```bash
npm run dev
# or
pnpm dev
```

The frontend will be available at `http://localhost:5173`

## 🏗️ Project Structure

```
annotation_engine/
├── backend/
│   ├── apps/           # Django applications
│   ├── config/         # Project configuration
│   ├── core/           # Core functionality
│   ├── media/          # Uploaded media files
│   ├── manage.py       # Django management script
│   ├── requirements.txt
│   └── .env.example
└── frontend/
    ├── src/            # React source code
    ├── dist/           # Production build
    ├── public/         # Static assets
    ├── package.json
    ├── vite.config.ts
    └── tsconfig.json
```

## 🔐 Environment Variables

### Backend (.env)
Create a `.env` file in the backend directory based on `.env.example`:
```env
SECRET_KEY=your-secret-key
DEBUG=True
MONGODB_URI=mongodb://localhost:27017/annotation_db
ALLOWED_HOSTS=localhost,127.0.0.1
CORS_ALLOWED_ORIGINS=http://localhost:5173
```

## 📝 Available Scripts

### Backend
- `python manage.py runserver` - Start development server
- `python manage.py migrate` - Run database migrations
- `python manage.py createsuperuser` - Create admin user
- `python manage.py test` - Run tests

### Frontend
- `npm run dev` - Start development server
- `npm run build` - Build for production
- `npm run preview` - Preview production build
- `npm run typecheck` - Run TypeScript type checking

## 🤝 Contributing

1. Fork the repository
2. Create your feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add some amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## 📄 License

This project is licensed under the MIT License - see the LICENSE file for details.

## 👥 Authors

Your Name - Priti Paudel Jaisi

## 🙏 Acknowledgments

- Django and Django REST Framework communities
- React and Vite communities
- All open-source contributors
