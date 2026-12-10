import EventEmitter from 'events';

const eventEmitter = new EventEmitter();

export default eventEmitter;

// Usage
/*
Emitting Events:
    import React from 'react'; // muss nicht importiert werden
    import eventEmitter from 'explorviz-frontend/src/utils/eventEmitter';

    const ComponentA = () => {
    const handleClick = () => {
        eventEmitter.emit('eventName', { data: 'some data' });
    };

    return <button onClick={handleClick}>Emit Event</button>;
    };

Listening for Events:
    import React, { useEffect } from 'react';
    import eventEmitter from 'explorviz-frontend/src/utils/eventEmitter';

    const ComponentB = () => {
    useEffect(() => {
        const eventHandler = (data) => {
        };

        eventEmitter.on('eventName', eventHandler);

        // Clean up the event listener on component unmount
        return () => {
        eventEmitter.removeListener('eventName', eventHandler);
        };
    }, []);

    return <div>Listening for events</div>;
    };
*/
