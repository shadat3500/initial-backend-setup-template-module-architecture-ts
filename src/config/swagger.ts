import { Express } from 'express';
import path from 'path';
import swaggerJsdoc from 'swagger-jsdoc';
import swaggerUi from 'swagger-ui-express';

/**
 * Swagger / OpenAPI docs, built from the @swagger comments in the route files.
 * Open: http://localhost:<PORT>/api-docs
 */

// Works in dev (src/**/*.ts) and after build (dist/**/*.js). Glob needs forward slashes on Windows.
const toGlob = (...parts: string[]) => path.join(__dirname, '..', ...parts).replace(/\\/g, '/');

const swaggerSpec = swaggerJsdoc({
  definition: {
    openapi: '3.0.0',
    info: {
      title: `${process.env.APP_NAME || 'New Project System'} – Documentation`,
      version: process.env.npm_package_version || '1.0.0',
      description:
        'All REST endpoints of the backend. Click **Authorize** and paste your access token to test protected routes.',
    },
    servers: [{ url: '/api/v1', description: 'This server' }],
    components: {
      securitySchemes: {
        bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
      },
      schemas: {
        ApiResponse: {
          type: 'object',
          properties: {
            code: { type: 'integer', example: 200 },
            message: { type: 'string', example: 'Success' },
            data: { type: 'object', nullable: true },
          },
        },
        SuccessResponse: { $ref: '#/components/schemas/ApiResponse' },
        ApiError: {
          type: 'object',
          properties: {
            code: { type: 'integer', example: 400 },
            message: { type: 'string', example: 'Validation error' },
          },
        },
        RegisterRequest: {
          type: 'object',
          required: ['fullName', 'email', 'phoneNumber', 'dateOfBirth', 'password'],
          properties: {
            fullName: { type: 'string', example: 'John Doe' },
            email: { type: 'string', format: 'email', example: 'john@example.com' },
            phoneNumber: { type: 'string', example: '+8801700000000' },
            dateOfBirth: { type: 'string', example: '2000-01-31' },
            password: { type: 'string', minLength: 8, example: 'Password123' },
          },
        },
        UserLogin: {
          type: 'object',
          required: ['email', 'password'],
          properties: {
            email: { type: 'string', format: 'email', example: 'john@example.com' },
            password: { type: 'string', example: 'Password123' },
          },
        },
        User: {
          type: 'object',
          additionalProperties: true,
          properties: {
            _id: { type: 'string', example: '665f1c2e8b3e4a0012345678' },
            fullName: { type: 'string', example: 'John Doe' },
            email: { type: 'string', example: 'john@example.com' },
            role: { type: 'string', example: 'user' },
            status: { type: 'string', example: 'active' },
          },
        },
        Tokens: {
          type: 'object',
          properties: {
            accessToken: { type: 'string', example: 'eyJhbGciOiJIUzI1NiIs...' },
            refreshToken: { type: 'string', example: 'eyJhbGciOiJIUzI1NiIs...' },
          },
        },
        AuthResponse: {
          type: 'object',
          properties: {
            code: { type: 'integer', example: 200 },
            message: { type: 'string', example: 'Login successful' },
            data: {
              type: 'object',
              properties: {
                user: { $ref: '#/components/schemas/User' },
                tokens: { $ref: '#/components/schemas/Tokens' },
              },
            },
          },
        },
      },
    },
  },
  apis: [toGlob('modules', '**', '*.{ts,js}'), toGlob('routes', '**', '*.{ts,js}')],
});

export const setupSwagger = (app: Express): void => {
  app.get('/api-docs.json', (req, res) => {
    res.json(swaggerSpec);
  });

  app.use(
    '/api-docs',
    swaggerUi.serve,
    swaggerUi.setup(swaggerSpec, {
      customSiteTitle: 'API Docs',
      swaggerOptions: {
        persistAuthorization: true, // keep the token after page reload
        displayRequestDuration: true,
        filter: true,
        tryItOutEnabled: true,
      },
    }),
  );
};
