# PayTrack — Smart Payment Reconciliation System

PayTrack is a travel booking and payment reconciliation application built with Next.js, TypeScript, and Supabase.

## Features

- Customer registration and login
- Admin dashboard
- Customer management
- Travel package management
- Customer booking portal
- Invoice generation
- Payment history
- Demo payment processing
- Payment reconciliation

## Technology Stack

- Next.js
- TypeScript
- Supabase
- PostgreSQL
- Razorpay (planned integration)

## Getting Started

Install dependencies:

```bash
npm install
```

Start the development server:

```bash
npm run dev
```

Open http://localhost:3000 in your browser.

## Environment Variables

Create a `.env.local` file in the project root and configure the required Supabase environment variables.

Never commit `.env.local` or expose secret keys.

## Payment Notice

The current payment mode is for demonstration purposes only. Real Razorpay payment processing has not yet been integrated.

## Deployment

PayTrack can be deployed using Vercel after configuring the required environment variables.