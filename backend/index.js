require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const Task = require('./models/Task');

const app = express();
const PORT = process.env.PORT || 5000;
const mongoUri = getMongoUri();

app.use(cors());
app.use(express.json());

function getMongoUri() {
    if (process.env.MONGO_URI) return process.env.MONGO_URI;

    const username = process.env.MONGO_USERNAME;
    const password = process.env.MONGO_PASSWORD;
    if (Boolean(username) !== Boolean(password)) {
        throw new Error('MONGO_USERNAME and MONGO_PASSWORD must be set together');
    }

    const credentials = username
        ? `${encodeURIComponent(username)}:${encodeURIComponent(password)}@`
        : '';
    const authSource = username ? '?authSource=admin' : '';
    const host = process.env.MONGO_HOST || 'localhost:27017';
    const database = encodeURIComponent(process.env.MONGO_DATABASE || 'mern_kanban');

    return `mongodb://${credentials}${host}/${database}${authSource}`;
}

app.get('/health/startup', (req, res) => {
    res.sendStatus(200);
});

app.get('/health/live', (req, res) => {
    res.sendStatus(200);
});

app.get('/health/ready', (req, res) => {
    if (mongoose.connection.readyState !== 1) {
        return res.status(503).json({ status: 'not ready' });
    }
    res.json({ status: 'ready' });
});

// GET all tasks
app.get('/api/tasks', async (req, res) => {
    try {
        const tasks = await Task.find().sort({ createdAt: -1 });
        res.json(tasks);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// POST a new task
app.post('/api/tasks', async (req, res) => {
    try {
        const newTask = new Task(req.body);
        await newTask.save();
        res.status(201).json(newTask);
    } catch (err) {
        res.status(400).json({ error: err.message });
    }
});

// PUT (Update task status)
app.put('/api/tasks/:id/status', async (req, res) => {
    try {
        const { status } = req.body;
        const updatedTask = await Task.findByIdAndUpdate(
            req.params.id, 
            { status }, 
            { new: true, runValidators: true }
        );
        if (!updatedTask) return res.status(404).json({ error: 'Task not found' });
        res.json(updatedTask);
    } catch (err) {
        res.status(400).json({ error: err.message });
    }
});

// DELETE a task
app.delete('/api/tasks/:id', async (req, res) => {
    try {
        await Task.findByIdAndDelete(req.params.id);
        res.json({ message: 'Task deleted' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

let shuttingDown = false;
let retryDelay = 1000;
let retryTimer;

function connectToDatabase() {
    mongoose.connect(mongoUri)
        .then(() => {
            retryDelay = 1000;
            console.log('Connected to MongoDB');
        })
        .catch((err) => {
            console.error('MongoDB connection failed:', err.message);
            if (!shuttingDown) {
                retryTimer = setTimeout(connectToDatabase, retryDelay);
                retryTimer.unref();
                retryDelay = Math.min(retryDelay * 2, 30000);
            }
        });
}

connectToDatabase();

const server = app.listen(PORT, () => {
    console.log(`Kanban Backend running on http://localhost:${PORT}`);
});

function shutdown(signal) {
    shuttingDown = true;
    clearTimeout(retryTimer);
    console.log(`${signal} received; shutting down`);

    server.close((err) => {
        if (err) {
            console.error('HTTP server shutdown failed:', err);
            process.exitCode = 1;
        }
        mongoose.disconnect().catch((disconnectError) => {
            console.error('MongoDB shutdown failed:', disconnectError);
            process.exitCode = 1;
        });
    });

    const forceExitTimer = setTimeout(() => {
        console.error('Graceful shutdown timed out');
        process.exit(1);
    }, 10000);
    forceExitTimer.unref();
}

process.once('SIGTERM', () => shutdown('SIGTERM'));
process.once('SIGINT', () => shutdown('SIGINT'));
