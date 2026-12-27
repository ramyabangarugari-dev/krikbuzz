FROM node:24-bookworm-slim
WORKDIR /app
COPY package*.json ./
RUN npm ci --ignore-scripts --omit=dev && mkdir /data && chown node:node /data
COPY *.js ./
COPY public ./public
COPY test/provider.js ./test/provider.js
USER node
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000 DB_PATH=/data/krikbuzz.db
VOLUME ["/data"]
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=4s CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/api/matches/demo/monitor').then(r=>r.json()).then(x=>process.exit(x.healthy?0:1)).catch(()=>process.exit(1))"
CMD ["node","supervisor.js"]
