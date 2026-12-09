# Kafka & Redis Documentation

## Table of Contents
1. [Why Kafka?](#why-kafka)
2. [Why Redis?](#why-redis)
3. [Architecture Overview](#architecture-overview)
4. [Use Cases in Our Application](#use-cases-in-our-application)
5. [Performance Benefits](#performance-benefits)

---

## Why Kafka?

### What is Kafka?
Apache Kafka is a distributed event streaming platform that allows applications to publish and subscribe to streams of records (events) in a fault-tolerant, scalable manner.

### Why We Use Kafka

#### 1. **Event-Driven Architecture**
- Kafka enables **asynchronous communication** between microservices
- Services can publish events without waiting for consumers to process them
- Decouples producers from consumers, improving system resilience

#### 2. **Real-Time Event Streaming**
We use Kafka for real-time event processing:
- **Post Events**: Like, comment, share notifications
- **Friend Requests**: Send, accept, reject events
- **Chat/Message Events**: Message sent, delivered, read status
- **User Activity**: Online/offline status tracking

#### 3. **Scalability & Horizontal Scaling**
- Kafka can handle **millions of events per second**
- Partitioned topics distribute load across multiple brokers
- Easy to add more consumers to handle increased load

#### 4. **Durability & Fault Tolerance**
- Events are **persisted to disk** (unlike in-memory queues)
- Replicated across multiple brokers for redundancy
- Can replay events from any point in time

#### 5. **Decoupling Services**
- Services don't need to know about each other
- A post service can publish "post.liked" event without knowing which services will consume it
- Notification service, analytics service, and others can all consume the same event

### Kafka Topics in Our Application

```typescript
export const KafkaTopics = {
  // Post events
  POST_CREATED: 'post.created',
  POST_LIKED: 'post.liked',
  POST_COMMENTED: 'post.commented',

  // Friend events
  FRIEND_REQUEST_SENT: 'friend.request.sent',
  FRIEND_REQUEST_ACCEPTED: 'friend.request.accepted',

  // Message events
  MESSAGE_SENT: 'message.sent',
  MESSAGE_DELIVERED: 'message.delivered',
  MESSAGE_READ: 'message.read',

  // Notification events
  NOTIFICATION_CREATED: 'notification.created',
}
```

### Example Flow
```
User likes a post → POST_LIKED event published to Kafka
                  ↓
    ┌─────────────┴─────────────┐
    ↓                           ↓
Notification Service      Analytics Service
(sends notification)      (tracks engagement)
```

---

## Why Redis?

### What is Redis?
Redis (Remote Dictionary Server) is an **in-memory data structure store** used as a database, cache, message broker, and streaming engine.

### Why We Use Redis

#### 1. **Caching (Primary Use Case)**
- **Ultra-fast data retrieval** (sub-millisecond latency)
- Reduces database load by caching frequently accessed data
- Examples:
  - User sessions
  - Frequently viewed posts
  - Friend lists
  - Trending content

#### 2. **Session Management**
- Store user session data for **fast authentication**
- JWT token blacklisting (for logout)
- Active user tracking
- Online/offline status

#### 3. **Rate Limiting**
- Track API request counts per user/IP
- Prevent abuse and DDoS attacks
- Example: Limit users to 100 requests per 15 minutes

#### 4. **Real-Time Features**
- **Socket.IO Adapter**: Enables horizontal scaling of WebSocket connections
- Multiple server instances can share real-time connections
- Pub/Sub for real-time notifications

#### 5. **Message Queue (Bull Queue)**
- Background job processing (emails, image processing)
- Retry failed jobs with exponential backoff
- Priority queues for urgent tasks

#### 6. **Temporary Data Storage**
- OTP codes (with automatic expiration)
- Password reset tokens
- Email verification codes
- Temporary file upload tracking

### Redis Data Structures We Use

```typescript
// 1. String (Key-Value)
await redisClient.set('user:123:session', JSON.stringify(sessionData), 'EX', 3600);

// 2. Set (Unique Collections)
await redisClient.sadd('online:users', userId); // Track online users

// 3. Hash (Object Storage)
await redisClient.hset('user:123:profile', 'name', 'John Doe');

// 4. Sorted Set (Leaderboards)
await redisClient.zadd('trending:posts', score, postId);

// 5. List (Queues)
await redisClient.lpush('email:queue', emailData);
```

### Redis Use Cases in Our Application

#### **Caching Strategy**
```typescript
// 1. Check Redis cache first
const cachedUser = await redisUtils.get(`user:${userId}`);
if (cachedUser) return cachedUser;

// 2. If not in cache, fetch from database
const user = await User.findById(userId);

// 3. Store in cache for future requests
await redisUtils.set(`user:${userId}`, user, 3600); // 1 hour TTL

return user;
```

#### **Socket.IO Redis Adapter**
```typescript
// Enables multiple server instances to share Socket.IO connections
io.adapter(createAdapter(redisPubClient, redisSubClient));

// When server A emits to a user, server B also receives it
io.to(userId).emit('notification', data); // Works across servers!
```

#### **Bull Queue for Email Sending**
```typescript
// Instead of blocking the request while sending email
await emailQueue.add({
  to: user.email,
  subject: 'Welcome to our app!',
  html: emailTemplate,
}, { priority: 5 });

// Email is processed in background by worker
```

---

## Architecture Overview

### High-Level Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                      Client (Frontend)                       │
└─────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────┐
│              Load Balancer (Nginx/AWS ALB)                   │
└─────────────────────────────────────────────────────────────┘
                              ↓
        ┌─────────────────────┴─────────────────────┐
        ↓                                           ↓
┌────────────────┐                          ┌────────────────┐
│  Node.js       │←─────Redis Adapter───────→│  Node.js       │
│  Server 1      │                           │  Server 2      │
│  (Worker 1-4)  │                           │  (Worker 1-4)  │
└────────────────┘                          └────────────────┘
        ↓                                           ↓
        └─────────────────────┬─────────────────────┘
                              ↓
        ┌─────────────────────────────────────────┐
        ↓                     ↓                   ↓
┌──────────────┐      ┌──────────────┐    ┌──────────────┐
│   MongoDB    │      │    Redis     │    │    Kafka     │
│  (Database)  │      │   (Cache)    │    │   (Events)   │
└──────────────┘      └──────────────┘    └──────────────┘
```

### Request Flow with Caching

```
1. User Request → Server
2. Server checks Redis cache
   ├─ If found → Return cached data (fast!)
   └─ If not found:
      ├─ Query MongoDB
      ├─ Store result in Redis
      └─ Return data
```

### Event Flow with Kafka

```
1. User action (like post) → Server
2. Server saves to MongoDB
3. Server publishes event to Kafka
4. Kafka distributes event to:
   ├─ Notification Service → Creates notification
   ├─ Analytics Service → Updates stats
   └─ Feed Service → Updates friend feeds
5. Socket.IO broadcasts to online users
```

---

## Use Cases in Our Application

### 1. **User Registration & OTP**
**Problem**: Sending OTP email blocks the API response
**Solution**: Use Bull Queue (Redis) for background email processing

```typescript
// ❌ Old way (blocking)
await sendEmail({ to: user.email, subject: 'OTP', text: otp });
res.json({ success: true }); // Delayed response

// ✅ New way (non-blocking)
await emailQueue.add({ to: user.email, subject: 'OTP', text: otp });
res.json({ success: true }); // Immediate response
```

### 2. **Real-Time Messaging**
**Kafka**: Stores message events for reliability
**Redis**: Caches recent messages for fast retrieval
**Socket.IO**: Delivers messages in real-time

```typescript
// Save message
const message = await Message.create({ ... });

// Publish to Kafka (for persistence & other services)
await sendKafkaEvent('message.sent', message.id, message);

// Cache in Redis (for quick access)
await redisUtils.set(`message:${message.id}`, message, 3600);

// Send via Socket.IO (for real-time delivery)
io.to(receiverId).emit('message:received', message);
```

### 3. **Friend Request Notifications**
**Flow**:
1. User sends friend request → Saved in MongoDB
2. Event published to Kafka (`friend.request.sent`)
3. Notification consumer creates notification
4. Socket.IO sends real-time notification to receiver

### 4. **Post Feed Generation**
**Caching Strategy**:
```typescript
// Check cache first
const feed = await redisUtils.get(`feed:${userId}`);
if (feed) return feed;

// Generate feed from database
const posts = await Post.find({ ... }).populate('user').limit(20);

// Cache for 5 minutes
await redisUtils.set(`feed:${userId}`, posts, 300);

return posts;
```

---

## Performance Benefits

### Without Redis & Kafka
- Every request hits MongoDB → **slow**
- Synchronous email sending → **blocking**
- Tightly coupled services → **fragile**
- Limited scalability → **bottleneck**

### With Redis & Kafka
- **90% faster** API responses (cache hits)
- **Non-blocking** background jobs
- **Horizontally scalable** architecture
- **Fault-tolerant** event processing
- **Real-time** notifications and updates

### Metrics (Example)
| Operation              | Without Redis | With Redis | Improvement |
|------------------------|---------------|------------|-------------|
| Get User Profile       | 50ms          | 2ms        | **25x faster** |
| Generate Feed          | 200ms         | 10ms       | **20x faster** |
| Send Email (blocking)  | 500ms         | 5ms        | **100x faster** |
| Check Online Users     | 100ms         | 1ms        | **100x faster** |

---

## Configuration

### Redis Configuration (`src/config/redis.ts`)
```typescript
export const redisClient = new Redis({
  host: config.redis.host,     // 'localhost' or Redis server
  port: config.redis.port,     // 6379
  password: config.redis.password,
  db: 0,
  retryStrategy: (times) => Math.min(times * 50, 2000),
});
```

### Kafka Configuration (`src/config/kafka.ts`)
```typescript
export const kafka = new Kafka({
  clientId: 'the-golden-society',
  brokers: ['localhost:9092'], // Kafka broker addresses
  retry: {
    initialRetryTime: 100,
    retries: 8,
  },
});
```

---

## Best Practices

### Redis
1. **Set Expiration Times**: Avoid memory bloat
   ```typescript
   await redisUtils.set('key', value, 3600); // 1 hour TTL
   ```

2. **Use Appropriate Data Structures**:
   - Strings for simple values
   - Sets for unique collections
   - Sorted Sets for rankings/leaderboards
   - Hashes for objects

3. **Cache Invalidation**: Clear cache when data changes
   ```typescript
   await User.findByIdAndUpdate(userId, updates);
   await redisUtils.delete(`user:${userId}`); // Invalidate cache
   ```

### Kafka
1. **Idempotent Consumers**: Handle duplicate events gracefully
2. **Error Handling**: Use dead letter queues for failed events
3. **Partitioning**: Use user ID as key for ordered processing
4. **Monitoring**: Track consumer lag and event processing time

---

## Monitoring & Troubleshooting

### Redis Monitoring
```bash
# Check Redis memory usage
redis-cli INFO memory

# Monitor commands in real-time
redis-cli MONITOR

# Check connected clients
redis-cli CLIENT LIST
```

### Kafka Monitoring
```bash
# List topics
kafka-topics.sh --list --bootstrap-server localhost:9092

# Check consumer lag
kafka-consumer-groups.sh --describe --group my-group --bootstrap-server localhost:9092
```

---

## Summary

### Kafka = Event Streaming & Service Decoupling
- **Asynchronous communication** between services
- **Event sourcing** for audit trails
- **Scalable** message processing

### Redis = Speed & Caching
- **In-memory storage** for ultra-fast access
- **Session management** and authentication
- **Background job queues** (Bull)
- **Socket.IO adapter** for scaling WebSockets

### Together They Provide:
✅ **High Performance** (sub-millisecond responses)
✅ **Scalability** (horizontal scaling)
✅ **Reliability** (fault-tolerant architecture)
✅ **Real-Time** (WebSocket + events)
✅ **Decoupled** (microservices-ready)

---

## Further Reading
- [Redis Documentation](https://redis.io/docs/)
- [Kafka Documentation](https://kafka.apache.org/documentation/)
- [Bull Queue](https://github.com/OptimalBits/bull)
- [Socket.IO Redis Adapter](https://socket.io/docs/v4/redis-adapter/)
